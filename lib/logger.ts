import "server-only";
import pino from "pino";

export const logger = pino({ base: undefined, messageKey: "message", timestamp: pino.stdTimeFunctions.isoTime });
