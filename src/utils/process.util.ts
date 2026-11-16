import { execFile } from "node:child_process";

export const promisifyExecFile = (
  command: string,
  args: string[]
): Promise<{ stdout: string; stderr: string }> => {
  return new Promise((resolve, reject) => {
    execFile(command, args, (error, stdout, stderr) => {
      if (error) reject(error);
      else resolve({ stdout, stderr });
    });
  });
};
