export const LONELOG_API_ERROR_CODES = {
	FILE_READ_FAILED: "FILE_READ_FAILED",
	FILE_WRITE_FAILED: "FILE_WRITE_FAILED",
	INVALID_FILE_TYPE: "INVALID_FILE_TYPE",
	INVALID_INPUT: "INVALID_INPUT",
} as const;

export type LonelogApiErrorCode =
	typeof LONELOG_API_ERROR_CODES[keyof typeof LONELOG_API_ERROR_CODES];

export class LonelogApiError extends Error {
	override name = "LonelogApiError";
	code: LonelogApiErrorCode;
	cause?: unknown;

	constructor(code: LonelogApiErrorCode, message: string, cause?: unknown) {
		super(message);
		this.code = code;
		this.cause = cause;
	}
}

export function isLonelogApiError(error: unknown): error is LonelogApiError {
	return error instanceof LonelogApiError;
}
