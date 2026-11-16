export interface VdfNode {
  key: string;
  value?: string;
  children: VdfNode[];
  valueStart?: number;
  valueEnd?: number;
  closeStart?: number;
}

export type VdfToken = {
  kind: "open" | "close" | "value";
  value: string;
  start: number;
  end: number;
};

export class VdfParser {
  public parse(contents: string): VdfNode[] {
    const tokens = this.tokenizeVdf(contents);
    const { nodes } = this.parseVdfObject(tokens, 0);
    return nodes;
  }

  public findValue(
    nodes: VdfNode[],
    keys: string[]
  ): string | undefined {
    const node = this.findNode(nodes, keys);
    return node?.value;
  }

  public findNode(
    nodes: VdfNode[],
    keys: string[]
  ): VdfNode | undefined {
    if (keys.length === 0) return undefined;
    const [key, ...remaining] = keys;
    const node = nodes.find((n) => n.key.toLowerCase() === key.toLowerCase());
    if (!node) return undefined;
    if (remaining.length === 0) return node;
    return this.findNode(node.children, remaining);
  }

  public findNodeWithClose(
    nodes: VdfNode[],
    keys: string[]
  ): VdfNode | undefined {
    if (keys.length === 0) return undefined;
    const [key, ...remaining] = keys;
    const node = nodes.find((n) => n.key.toLowerCase() === key.toLowerCase());
    if (!node) return undefined;
    if (remaining.length === 0) return node;
    return this.findNodeWithClose(node.children, remaining);
  }

  public decodeValue(value: string): string {
    return value.replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  }

  public encodeValue(value: string): string {
    return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  }

  public replaceValue(
    contents: string,
    node: VdfNode,
    newValue: string
  ): string {
    if (
      node.valueStart === undefined ||
      node.valueEnd === undefined
    ) {
      throw new Error("VdfNode has no value positions");
    }
    const encoded = this.encodeValue(newValue);
    return (
      contents.slice(0, node.valueStart) +
      encoded +
      contents.slice(node.valueEnd)
    );
  }

  public insertLaunchOptions(
    contents: string,
    root: VdfNode[],
    appId: string,
    options: string
  ): string {
    const appsPath = [
      "UserLocalConfigStore",
      "Software",
      "Valve",
      "Steam",
      "apps",
    ];
    const appPath = [...appsPath, appId];

    const parent =
      this.findNodeWithClose(root, appPath) ??
      this.findNodeWithClose(root, appsPath) ??
      this.findNodeWithClose(root, [
        "UserLocalConfigStore",
        "Software",
        "Valve",
        "Steam",
      ]);

    if (!parent || parent.closeStart === undefined) {
      throw new Error("Could not locate Steam app settings for insertion");
    }

    const parentClose = parent.closeStart;
    const lineStart =
      contents.slice(0, parentClose).lastIndexOf("\n") + 1;
    const slice = contents.slice(lineStart, parentClose);
    let indentation = "";
    for (const c of slice) {
      if (c === " " || c === "\t") {
        indentation += c;
      } else {
        break;
      }
    }

    const escaped = this.encodeValue(options);
    const appExists = this.findNode(root, appPath) !== undefined;
    const appsExists = this.findNode(root, appsPath) !== undefined;

    let insertion: string;
    if (appExists) {
      insertion = `\n${indentation}\t"LaunchOptions"\t\t${escaped}`;
    } else if (appsExists) {
      insertion = `\n${indentation}\t"${appId}"\t\t{\n${indentation}\t\t\t"LaunchOptions"\t\t${escaped}\n${indentation}\t\t}`;
    } else {
      insertion = `\n${indentation}\t"apps"\t\t{\n${indentation}\t\t\t"${appId}"\t\t{\n${indentation}\t\t\t\t"LaunchOptions"\t\t${escaped}\n${indentation}\t\t\t}}\n${indentation}\t\t}`;
    }

    return (
      contents.slice(0, parentClose) +
      insertion +
      contents.slice(parentClose)
    );
  }

  private tokenizeVdf(contents: string): VdfToken[] {
    const tokens: VdfToken[] = [];
    let i = 0;
    while (i < contents.length) {
      const ch = contents[i];
      if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
        i++;
        continue;
      }
      if (ch === "/" && contents[i + 1] === "/") {
        const end = contents.indexOf("\n", i);
        i = end === -1 ? contents.length : end + 1;
        continue;
      }
      if (ch === "{") {
        tokens.push({ kind: "open", value: "{", start: i, end: i + 1 });
        i++;
        continue;
      }
      if (ch === "}") {
        tokens.push({ kind: "close", value: "}", start: i, end: i + 1 });
        i++;
        continue;
      }
      if (ch === '"') {
        const start = i;
        i++;
        let value = "";
        while (i < contents.length && contents[i] !== '"') {
          if (contents[i] === "\\" && i + 1 < contents.length) {
            i++;
            const next = contents[i];
            if (next === '"') value += '"';
            else if (next === "\\") value += "\\";
            else value += next;
          } else {
            value += contents[i];
          }
          i++;
        }
        const end = i + 1;
        i++;
        tokens.push({ kind: "value", value, start, end });
        continue;
      }
      const start = i;
      let value = "";
      while (
        i < contents.length &&
        ![" ", "\t", "\n", "\r", "{", "}", '"', "/"].includes(contents[i])
      ) {
        value += contents[i];
        i++;
      }
      tokens.push({ kind: "value", value, start, end: i });
    }
    return tokens;
  }

  private parseVdfObject(
    tokens: VdfToken[],
    index: number
  ): { nodes: VdfNode[]; index: number } {
    const nodes: VdfNode[] = [];
    while (index < tokens.length && tokens[index].kind !== "close") {
      const keyToken = tokens[index];
      if (keyToken.kind !== "value") break;
      const key = keyToken.value;
      index++;
      if (index >= tokens.length) break;
      const next = tokens[index];
      index++;
      if (next.kind === "open") {
        const { nodes: children, index: newIndex } = this.parseVdfObject(
          tokens,
          index
        );
        const closeToken = tokens[newIndex];
        nodes.push({ key, children, closeStart: closeToken.start });
        index = newIndex + 1;
      } else if (next.kind === "value") {
        nodes.push({
          key,
          value: next.value,
          valueStart: next.start,
          valueEnd: next.end,
          children: [],
        });
      }
    }
    return { nodes, index };
  }
}
