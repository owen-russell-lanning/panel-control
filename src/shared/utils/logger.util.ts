import * as winston from "winston";
import { Constructor } from "../../shared/types";

export function createChildLogger<T>(
  parentLogger: winston.Logger,
  serviceClass: Constructor<T>
): winston.Logger {
  return parentLogger.child({ service: serviceClass.name });
}
