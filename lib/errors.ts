export class ActionError extends Error {
  constructor(readonly status: 400 | 401 | 403 | 404 | 409 | 429, message: string) {
    super(message);
    this.name = "ActionError";
  }
}
