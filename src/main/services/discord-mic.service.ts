import { app, safeStorage } from "electron";
import { randomUUID } from "crypto";
import * as fs from "fs";
import * as net from "net";
import * as os from "os";
import * as path from "path";
import * as winston from "winston";

const LEGACY_DISCORD_CLIENT_ID = "1567995175748370472";
const DISCORD_REDIRECT_URI = "http://127.0.0.1";
const RPC_TIMEOUT_MS = 15_000;
const RPC_AUTHORIZE_TIMEOUT_MS = 120_000;
const TOKEN_REQUEST_TIMEOUT_MS = 20_000;

interface RpcResponse {
  cmd?: string;
  data?: Record<string, unknown>;
  evt?: string;
  nonce?: string;
}

interface StoredCredentials {
  clientId: string;
  clientSecret: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export interface DiscordVoiceState {
  muted: boolean;
  deafened: boolean;
}

export interface DiscordCurrentCall {
  channelName: string;
  participantCount?: number;
}

interface PendingRequest {
  resolve: (value: RpcResponse) => void;
  reject: (error: Error) => void;
  timeout: NodeJS.Timeout;
}

class DiscordRpcClient {
  private buffer = Buffer.alloc(0);
  private readonly pending = new Map<string, PendingRequest>();
  private readyResolve: (() => void) | undefined;
  private readyReject: ((error: Error) => void) | undefined;
  private readonly readyPromise: Promise<void>;
  private ready = false;
  private isConnected = true;

  private constructor(private readonly socket: net.Socket) {
    this.readyPromise = new Promise((resolve, reject) => {
      this.readyResolve = resolve;
      this.readyReject = reject;
    });
    socket.on("data", (chunk: Buffer) => this.consume(chunk));
    socket.on("error", (error) => {
      this.isConnected = false;
      this.rejectAll(error);
    });
    socket.on("close", () => {
      this.isConnected = false;
      this.rejectAll(new Error("Discord RPC connection closed"));
    });
  }

  public static async connect(): Promise<DiscordRpcClient> {
    const addresses = DiscordRpcClient.getSocketAddresses();
    let lastError: Error | undefined;
    for (const address of addresses) {
      const socket = net.createConnection(address);
      try {
        await new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(
            () => reject(new Error("Timed out connecting to Discord")),
            1500
          );
          socket.once("connect", () => {
            clearTimeout(timeout);
            resolve();
          });
          socket.once("error", (error) => {
            clearTimeout(timeout);
            reject(error);
          });
        });
        return new DiscordRpcClient(socket);
      } catch (error) {
        lastError =
          error instanceof Error ? error : new Error(String(error));
        socket.destroy();
      }
    }
    throw new Error(
      `Could not connect to Discord's local RPC. Make sure Discord is running. ${lastError?.message ?? ""}`.trim()
    );
  }

  public async handshake(clientId: string): Promise<void> {
    this.writePacket(0, {
      v: 1,
      client_id: clientId,
    });
    await this.withTimeout(
      this.readyPromise,
      RPC_TIMEOUT_MS,
      "Discord RPC handshake timed out"
    );
  }

  public request(
    cmd: string,
    args: Record<string, unknown> = {},
    timeoutMs = RPC_TIMEOUT_MS
  ): Promise<RpcResponse> {
    const nonce = randomUUID();
    return new Promise<RpcResponse>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(nonce);
        reject(new Error(`Discord RPC command ${cmd} timed out`));
      }, timeoutMs);
      this.pending.set(nonce, { resolve, reject, timeout });
      try {
        this.writePacket(1, { cmd, args, nonce });
      } catch (error) {
        clearTimeout(timeout);
        this.pending.delete(nonce);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  public get connected(): boolean {
    return this.isConnected;
  }

  public close(): void {
    this.isConnected = false;
    this.socket.destroy();
  }

  private static getSocketAddresses(): string[] {
    if (process.platform === "win32") {
      return Array.from({ length: 10 }, (_, index) => `\\\\?\\pipe\\discord-ipc-${index}`);
    }
    const directories = [
      process.env.XDG_RUNTIME_DIR,
      process.env.TMPDIR,
      process.env.TMP,
      process.env.TEMP,
      os.tmpdir(),
      "/tmp",
    ].filter((directory): directory is string => Boolean(directory));
    return [...new Set(directories)].flatMap((directory) =>
      Array.from({ length: 10 }, (_, index) =>
        path.join(directory, `discord-ipc-${index}`)
      )
    );
  }

  private writePacket(opcode: number, payload: unknown): void {
    const body = Buffer.from(JSON.stringify(payload), "utf8");
    this.writeRawPacket(opcode, body);
  }

  private writeRawPacket(opcode: number, body: Buffer): void {
    const header = Buffer.alloc(8);
    header.writeUInt32LE(opcode, 0);
    header.writeUInt32LE(body.length, 4);
    this.socket.write(Buffer.concat([header, body]));
  }

  private consume(chunk: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length >= 8) {
      const opcode = this.buffer.readUInt32LE(0);
      const length = this.buffer.readUInt32LE(4);
      if (length > 1_048_576) {
        this.socket.destroy(new Error("Discord RPC frame is too large"));
        return;
      }
      if (this.buffer.length < 8 + length) {
        return;
      }
      const body = this.buffer.subarray(8, 8 + length);
      this.buffer = this.buffer.subarray(8 + length);
      if (opcode === 3) {
        this.writeRawPacket(4, body);
      } else if (opcode === 1) {
        this.handleFrame(body);
      }
    }
  }

  private handleFrame(body: Buffer): void {
    let response: RpcResponse;
    try {
      response = JSON.parse(body.toString("utf8")) as RpcResponse;
    } catch (error) {
      this.rejectAll(
        new Error(`Invalid response from Discord RPC: ${String(error)}`)
      );
      return;
    }
    if (response.evt === "READY" && !this.ready) {
      this.ready = true;
      this.readyResolve?.();
      this.readyResolve = undefined;
      this.readyReject = undefined;
    }
    if (response.evt === "ERROR" && !response.nonce) {
      this.readyReject?.(
        new Error(String(response.data?.message ?? "Discord RPC error"))
      );
      return;
    }
    if (!response.nonce) {
      return;
    }
    const pending = this.pending.get(response.nonce);
    if (!pending) {
      return;
    }
    clearTimeout(pending.timeout);
    this.pending.delete(response.nonce);
    if (response.evt === "ERROR") {
      pending.reject(
        new Error(String(response.data?.message ?? "Discord RPC error"))
      );
    } else {
      pending.resolve(response);
    }
  }

  private rejectAll(error: Error): void {
    this.readyReject?.(error);
    this.readyReject = undefined;
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timeout);
      pending.reject(error);
    }
    this.pending.clear();
  }

  private async withTimeout<T>(
    promise: Promise<T>,
    timeoutMs: number,
    message: string
  ): Promise<T> {
    let timeout: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<T>((_, reject) => {
          timeout = setTimeout(() => reject(new Error(message)), timeoutMs);
        }),
      ]);
    } finally {
      if (timeout) {
        clearTimeout(timeout);
      }
    }
  }
}

export class DiscordMicService {
  private readonly credentialPath = path.join(
    app.getPath("userData"),
    "discord-rpc-credentials"
  );
  private credentials: StoredCredentials | undefined;
  private client: DiscordRpcClient | undefined;
  private authenticatedToken: string | undefined;
  private isConnecting = false;

  constructor(public readonly logger: winston.Logger) {}

  public async getVoiceState(): Promise<DiscordVoiceState | undefined> {
    const credentials = this.getStoredCredentials();
    if (!credentials) {
      return undefined;
    }
    const client = await this.getAuthenticatedClient(credentials);
    const response = await client.request("GET_VOICE_SETTINGS");
    const muted = response.data?.mute;
    const deafened = response.data?.deaf;
    if (typeof muted !== "boolean" || typeof deafened !== "boolean") {
      throw new Error("Discord did not return the voice settings");
    }
    return { muted, deafened };
  }

  public getIntegrationStatus(): boolean {
    return Boolean(this.getStoredCredentials());
  }

  public async getCurrentCall(): Promise<DiscordCurrentCall | null | undefined> {
    const credentials = this.getStoredCredentials();
    if (!credentials) {
      return undefined;
    }
    const client = await this.getAuthenticatedClient(credentials);
    const response = await client.request("GET_SELECTED_VOICE_CHANNEL");
    const channel = response.data;
    if (!channel || typeof channel.id !== "string") {
      return null;
    }
    const voiceStates = channel.voice_states;
    return {
      channelName:
        typeof channel.name === "string" && channel.name
          ? channel.name
          : "Voice call",
      ...(Array.isArray(voiceStates)
        ? { participantCount: voiceStates.length }
        : {}),
    };
  }

  public async authorize(
    clientId: string,
    clientSecret: string
  ): Promise<boolean> {
    if (!/^\d{1,32}$/.test(clientId.trim())) {
      throw new TypeError("A valid Discord application client ID is required");
    }
    if (!clientSecret.trim()) {
      throw new TypeError("Discord application client secret is required");
    }
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error("Secure storage is unavailable on this system");
    }
    const normalizedClientId = clientId.trim();
    const normalizedClientSecret = clientSecret.trim();
    const client = await this.openClient(normalizedClientId);
    try {
      const authorization = await client.request("AUTHORIZE", {
        client_id: normalizedClientId,
        scopes: ["rpc"],
      }, RPC_AUTHORIZE_TIMEOUT_MS);
      const code = authorization.data?.code;
      if (typeof code !== "string" || !code) {
        throw new Error("Discord did not return an authorization code");
      }
      const credentials = await this.exchangeToken(
        normalizedClientId,
        normalizedClientSecret,
        "authorization_code",
        { code }
      );
      await this.authenticate(client, credentials.accessToken);
      await this.getVoiceStateFromClient(client);
      this.saveCredentials(credentials);
      return true;
    } catch (error) {
      client.close();
      if (this.client === client) {
        this.client = undefined;
        this.authenticatedToken = undefined;
      }
      throw error;
    }
  }

  public async toggleMicrophone(): Promise<boolean> {
    return this.toggleVoiceSetting("mute");
  }

  public async toggleDeafen(): Promise<boolean> {
    return this.toggleVoiceSetting("deaf");
  }

  private async toggleVoiceSetting(
    setting: "mute" | "deaf"
  ): Promise<boolean> {
    const credentials = this.getStoredCredentials();
    if (!credentials) {
      throw new Error("Connect Discord before changing voice settings");
    }
    const client = await this.getAuthenticatedClient(credentials);
    const response = await client.request("GET_VOICE_SETTINGS");
    const currentValue = response.data?.[setting];
    if (typeof currentValue !== "boolean") {
      throw new Error(`Discord did not return the ${setting} state`);
    }
    const nextValue = !currentValue;
    await client.request("SET_VOICE_SETTINGS", { [setting]: nextValue });
    return nextValue;
  }

  public stop(): void {
    this.client?.close();
    this.client = undefined;
    this.authenticatedToken = undefined;
  }

  public disconnect(): void {
    this.stop();
    this.credentials = undefined;
    if (fs.existsSync(this.credentialPath)) {
      fs.unlinkSync(this.credentialPath);
    }
  }

  private async getVoiceStateFromClient(
    client: DiscordRpcClient
  ): Promise<DiscordVoiceState> {
    const response = await client.request("GET_VOICE_SETTINGS");
    const muted = response.data?.mute;
    const deafened = response.data?.deaf;
    if (typeof muted !== "boolean" || typeof deafened !== "boolean") {
      throw new Error("Discord did not return the voice settings");
    }
    return { muted, deafened };
  }

  private async getAuthenticatedClient(
    credentials: StoredCredentials
  ): Promise<DiscordRpcClient> {
    if (this.isConnecting) {
      throw new Error("Discord RPC is already connecting");
    }
    this.isConnecting = true;
    try {
      let currentCredentials = credentials;
      if (currentCredentials.expiresAt <= Date.now() + 60_000) {
        currentCredentials = await this.exchangeToken(
          currentCredentials.clientId,
          currentCredentials.clientSecret,
          "refresh_token",
          { refreshToken: currentCredentials.refreshToken }
        );
        this.saveCredentials(currentCredentials);
      }
      if (
        this.client &&
        this.client.connected &&
        this.authenticatedToken === currentCredentials.accessToken
      ) {
        return this.client;
      }
      this.client?.close();
      this.client = await this.openClient(currentCredentials.clientId);
      await this.authenticate(this.client, currentCredentials.accessToken);
      return this.client;
    } finally {
      this.isConnecting = false;
    }
  }

  private async openClient(clientId: string): Promise<DiscordRpcClient> {
    const client = await DiscordRpcClient.connect();
    try {
      await client.handshake(clientId);
      this.client = client;
      return client;
    } catch (error) {
      client.close();
      throw error;
    }
  }

  private async authenticate(
    client: DiscordRpcClient,
    accessToken: string
  ): Promise<void> {
    await client.request("AUTHENTICATE", { access_token: accessToken });
    this.authenticatedToken = accessToken;
  }

  private async exchangeToken(
    clientId: string,
    clientSecret: string,
    grantType: "authorization_code" | "refresh_token",
    options: { code?: string; refreshToken?: string }
  ): Promise<StoredCredentials> {
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: grantType,
      ...(options.code ? { code: options.code } : {}),
      ...(options.code ? { redirect_uri: DISCORD_REDIRECT_URI } : {}),
      ...(options.refreshToken ? { refresh_token: options.refreshToken } : {}),
    });
    let response: Response;
    try {
      response = await fetch("https://discord.com/api/oauth2/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        signal: AbortSignal.timeout(TOKEN_REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        throw new Error(
          "Timed out contacting Discord's authorization service. Check your internet connection and try again."
        );
      }
      throw new Error(
        `Could not contact Discord's authorization service: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }
    if (!response.ok) {
      const bodyText = await response.text();
      throw new Error(`Discord authorization failed: ${bodyText}`);
    }
    const data = (await response.json()) as {
      access_token?: unknown;
      refresh_token?: unknown;
      expires_in?: unknown;
    };
    if (
      typeof data.access_token !== "string" ||
      typeof data.refresh_token !== "string" ||
      typeof data.expires_in !== "number"
    ) {
      throw new Error("Discord returned an invalid OAuth token response");
    }
    return {
      clientId,
      clientSecret,
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: Date.now() + data.expires_in * 1000,
    };
  }

  private getStoredCredentials(): StoredCredentials | undefined {
    if (this.credentials) {
      return this.credentials;
    }
    if (!fs.existsSync(this.credentialPath)) {
      return undefined;
    }
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error("Secure storage is unavailable on this system");
    }
    const encrypted = fs.readFileSync(this.credentialPath);
    const parsed = JSON.parse(
      safeStorage.decryptString(encrypted)
    ) as Partial<StoredCredentials>;
    const clientSecret = parsed.clientSecret;
    const accessToken = parsed.accessToken;
    const refreshToken = parsed.refreshToken;
    const expiresAt = parsed.expiresAt;
    if (
      (parsed.clientId !== undefined &&
        (typeof parsed.clientId !== "string" ||
          !/^\d{1,32}$/.test(parsed.clientId))) ||
      typeof clientSecret !== "string" ||
      typeof accessToken !== "string" ||
      typeof refreshToken !== "string" ||
      typeof expiresAt !== "number"
    ) {
      throw new Error("Stored Discord authorization data is invalid");
    }
    const credentials: StoredCredentials = {
      clientId: parsed.clientId ?? LEGACY_DISCORD_CLIENT_ID,
      clientSecret,
      accessToken,
      refreshToken,
      expiresAt,
    };
    this.credentials = credentials;
    return credentials;
  }

  private saveCredentials(credentials: StoredCredentials): void {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error("Secure storage is unavailable on this system");
    }
    fs.mkdirSync(path.dirname(this.credentialPath), { recursive: true });
    fs.writeFileSync(
      this.credentialPath,
      safeStorage.encryptString(JSON.stringify(credentials)),
      { mode: 0o600 }
    );
    this.credentials = credentials;
  }
}
