import { HttpErrorResponse } from '@angular/common/http';

const DEFAULT_FALLBACK = 'Something went wrong. Please try again.';

function asTrimmedString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function extractValidationMessages(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (typeof entry === 'string') return entry.trim();
      if (entry && typeof entry === 'object') {
        const record = entry as Record<string, unknown>;
        return (
          asTrimmedString(record['defaultMessage']) ?? asTrimmedString(record['message']) ?? ''
        );
      }
      return '';
    })
    .filter((m): m is string => m.length > 0);
}

/**
 * Extracts a user-facing message from an HTTP / unknown error.
 *
 * Handles, in order:
 *  - a plain string error body
 *  - the app's standard envelope: { message, error, status, timestamp }
 *  - Spring ProblemDetail: { title, detail }
 *  - a generic `error` field
 *  - Bean Validation payloads: `errors` / `fieldErrors` arrays
 *  - network failures (status 0)
 *  - HttpErrorResponse.message / Error.message
 *  - the provided fallback
 */
export function extractHttpErrorMessage(err: unknown, fallback: string = DEFAULT_FALLBACK): string {
  if (err instanceof HttpErrorResponse) {
    const body = err.error;

    const stringBody = asTrimmedString(body);
    if (stringBody) return stringBody;

    if (body && typeof body === 'object') {
      const record = body as Record<string, unknown>;

      const message = asTrimmedString(record['message']);
      if (message) return message;

      const detail = asTrimmedString(record['detail']);
      if (detail) return detail;

      const title = asTrimmedString(record['title']);
      if (title) return title;

      const errorField = asTrimmedString(record['error']);
      if (errorField) return errorField;

      const errors = extractValidationMessages(record['errors']);
      if (errors.length > 0) return errors.join(' ');

      const fieldErrors = extractValidationMessages(record['fieldErrors']);
      if (fieldErrors.length > 0) return fieldErrors.join(' ');
    }

    if (err.status === 0) {
      return 'Unable to reach the server. Check your connection and try again.';
    }

    return asTrimmedString(err.message) ?? fallback;
  }

  if (err instanceof Error) {
    return asTrimmedString(err.message) ?? fallback;
  }

  return asTrimmedString(err) ?? fallback;
}
