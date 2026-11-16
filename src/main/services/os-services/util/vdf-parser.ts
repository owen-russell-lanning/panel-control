export interface VdfNode {
  key: string;
  value?: string;
  children: VdfNode[];
}

export type VdfToken = {
  kind: "open" | "close" | "value";
  value: string;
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

  public decodeValue(value: string): string {
    return value.replace(/\\"/g, '"').replace(/\\\\/g, "\\");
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
        tokens.push({ kind: "open", value: "{" });
        i++;
        continue;
      }
      if (ch === "}") {
        tokens.push({ kind: "close", value: "}" });
        i++;
        continue;
      }
      if (ch === '"') {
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
        i++;
        tokens.push({ kind: "value", value });
        continue;
      }
      let value = "";
      while (
        i < contents.length &&
        ![" ", "\t", "\n", "\r", "{", "}", '"', "/"].includes(contents[i])
      ) {
        value += contents[i];
        i++;
      }
      tokens.push({ kind: "value", value });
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
        nodes.push({ key, children });
        index = newIndex + 1;
      } else if (next.kind === "value") {
        nodes.push({ key, value: next.value, children: [] });
      }
    }
    return { nodes, index };
  }

  private findNode(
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
}
