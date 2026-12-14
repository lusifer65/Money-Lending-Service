export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}
export const notFound = (what = "Not found / नहीं मिला") => new ApiError(404, what);
export const forbidden = (msg = "Not allowed / अनुमति नहीं है") => new ApiError(403, msg);
export const badRequest = (msg: string, details?: unknown) => new ApiError(400, msg, details);
export const conflict = (msg: string) => new ApiError(409, msg);
