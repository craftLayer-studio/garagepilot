export class StoreError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "StoreError";
  }
}

export const notFound = (what: string) => new StoreError(404, `${what} not found`);
export const forbidden = () => new StoreError(403, "You do not have permission for this action");
