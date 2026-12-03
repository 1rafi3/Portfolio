export class CmsError extends Error {
  readonly code: string;
  readonly status: number;
  readonly fieldErrors?: Record<string, string[]>;

  constructor(
    code: string,
    message: string,
    status = 400,
    fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "CmsError";
    this.code = code;
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export interface ICmsActionError {
  ok: false;
  code: string;
  message: string;
  fieldErrors?: Record<string, string[]>;
}

export interface ICmsActionSuccess<T> {
  ok: true;
  message: string;
  data: T;
}

export type TCmsActionResult<T> = ICmsActionSuccess<T> | ICmsActionError;

export function getPgErrorCode(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const errObj = error as { code?: unknown; cause?: unknown };
  if (typeof errObj.code === "string") return errObj.code;
  if (errObj.cause && typeof errObj.cause === "object") {
    const causeObj = errObj.cause as { code?: unknown };
    if (typeof causeObj.code === "string") return causeObj.code;
  }
  return null;
}

export function toSafeCmsActionError(error: unknown): ICmsActionError {
  if (error instanceof CmsError) {
    return {
      ok: false,
      code: error.code,
      message: error.message,
      ...(error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}),
    };
  }

  const pgCode = getPgErrorCode(error);
  if (pgCode === "23505") {
    return {
      ok: false,
      code: "CONFLICT",
      message: "A record with that unique value already exists.",
    };
  }
  if (pgCode === "23503") {
    return {
      ok: false,
      code: "CONSTRAINT_VIOLATION",
      message: "Cannot complete action because other records still reference this item.",
    };
  }

  console.error(
    "CMS mutation error:",
    error instanceof Error ? error.message : "Unexpected error",
  );
  return {
    ok: false,
    code: "INTERNAL_ERROR",
    message: "Unable to complete operation. Please try again.",
  };
}
