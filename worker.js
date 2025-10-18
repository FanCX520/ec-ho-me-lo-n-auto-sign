/**
 * Echomelon.com Auto Check-in Cloudflare Worker
 *
 * Required environment variables:
 * - SESSION_TOKEN or COOKIE (full cookie header)
 * Optional environment variables:
 * - CALLBACK_URL (to populate authjs.callback-url cookie)
 * - EXTRA_COOKIES (additional cookie pairs separated by semicolons)
 * - USER_AGENT (custom User-Agent header)
 * - CHECKIN_PAYLOAD (custom POST body if the target endpoint expects payload)
 */

const CHECKIN_URL = 'https://echomelon.com/app/checkin?/checkIn';
const STATUS_URL = 'https://echomelon.com/app/checkin/__data.json?x-sveltekit-invalidated=11';
const REFERER = 'https://echomelon.com/app/checkin';
const ORIGIN = 'https://echomelon.com';
const DEFAULT_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

export default {
  async fetch(request, env) {
    if (request.method !== 'GET' && request.method !== 'POST') {
      return new Response('Method Not Allowed', {
        status: 405,
        headers: { Allow: 'GET, POST' },
      });
    }

    try {
      const result = await performCheckIn(env);

      return new Response(JSON.stringify(result, null, 2), {
        status: result.success ? 200 : 500,
        headers: {
          'Content-Type': 'application/json',
        },
      });
    } catch (error) {
      console.error('[echomelon-checkin] Request execution error', error);

      return new Response(
        JSON.stringify(
          {
            success: false,
            error: error.message,
            timestamp: new Date().toISOString(),
          },
          null,
          2,
        ),
        {
          status: 500,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      );
    }
  },

  async scheduled(event, env) {
    try {
      const result = await performCheckIn(env);
      console.log(
        '[echomelon-checkin] Scheduled execution finished',
        JSON.stringify({ success: result.success, message: result.message, timestamp: result.timestamp }),
      );
    } catch (error) {
      console.error('[echomelon-checkin] Scheduled execution failed', error);
      throw error;
    }
  },
};

async function performCheckIn(env) {
  const logs = [];
  const timestamp = new Date().toISOString();
  const cookieHeader = buildCookieHeader(env, logs);
  const userAgent = (env.USER_AGENT && env.USER_AGENT.trim()) || DEFAULT_USER_AGENT;

  logs.push('Starting Echomelon check-in workflow');

  const statusBefore = await fetchStatus(cookieHeader, userAgent, 'before check-in', logs);
  if (statusBefore && (statusBefore.httpStatus === 401 || statusBefore.httpStatus === 403)) {
    const message = 'Authentication failed - please verify SESSION_TOKEN / COOKIE values';
    logs.push(message);

    return {
      success: false,
      timestamp,
      message,
      checkIn: null,
      status: {
        before: statusBefore,
        after: null,
      },
      logs,
    };
  }

  const headers = {
    cookie: cookieHeader,
    'content-type': 'application/x-www-form-urlencoded',
    accept: 'application/json',
    origin: ORIGIN,
    referer: REFERER,
    'x-sveltekit-action': 'true',
    'user-agent': userAgent,
  };

  logs.push('Dispatching check-in POST request');

  const checkInResponse = await fetch(CHECKIN_URL, {
    method: 'POST',
    headers,
    body: env.CHECKIN_PAYLOAD ?? '',
  });

  const checkInText = await checkInResponse.text();
  const parsedCheckIn = parseJsonSafe(checkInText);

  logs.push(`Check-in response status: ${checkInResponse.status}`);

  const statusAfter = await fetchStatus(cookieHeader, userAgent, 'after check-in', logs);
  const message = getCheckInMessage(checkInResponse.status, parsedCheckIn.data, parsedCheckIn.raw);
  const success = determineSuccess(checkInResponse.status, parsedCheckIn.data, parsedCheckIn.raw);

  logs.push(`Check-in result: ${message}`);

  return {
    success,
    timestamp,
    message,
    checkIn: {
      httpStatus: checkInResponse.status,
      ok: checkInResponse.ok,
      data: parsedCheckIn.data ?? undefined,
      raw: parsedCheckIn.data ? undefined : parsedCheckIn.raw,
    },
    status: {
      before: statusBefore,
      after: statusAfter,
    },
    logs,
  };
}

function determineSuccess(status, data, raw) {
  if (status >= 200 && status < 300) {
    if (data && typeof data === 'object') {
      if (data.success === true || data.type === 'success') {
        return true;
      }
      if (typeof data.message === 'string' && /already/i.test(data.message)) {
        return true;
      }
    }

    if (raw && /already/i.test(raw)) {
      return true;
    }

    return true;
  }

  return false;
}

function buildCookieHeader(env, logs) {
  const segments = [];

  if (env.COOKIE) {
    segments.push(normalizeCookieSegment(env.COOKIE));
    logs.push('Using COOKIE environment variable');
  }

  if (env.SESSION_TOKEN) {
    segments.push(`__Secure-authjs.session-token=${env.SESSION_TOKEN.trim()}`);
    logs.push('Added __Secure-authjs.session-token from SESSION_TOKEN');
  }

  if (env.CALLBACK_URL) {
    segments.push(`authjs.callback-url=${env.CALLBACK_URL.trim()}`);
    logs.push('Added authjs.callback-url from CALLBACK_URL');
  }

  if (env.EXTRA_COOKIES) {
    segments.push(normalizeCookieSegment(env.EXTRA_COOKIES));
    logs.push('Added supplementary cookies from EXTRA_COOKIES');
  }

  const cookieHeader = segments.filter(Boolean).join('; ');

  if (!cookieHeader) {
    throw new Error('Missing cookie configuration. Set SESSION_TOKEN or COOKIE environment variable.');
  }

  return cookieHeader;
}

function normalizeCookieSegment(segment) {
  return segment
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .join('; ');
}

async function fetchStatus(cookie, userAgent, label, logs) {
  logs.push(`Fetching status (${label})`);

  try {
    const response = await fetch(STATUS_URL, {
      method: 'GET',
      headers: {
        cookie,
        accept: 'application/json',
        origin: ORIGIN,
        referer: REFERER,
        'user-agent': userAgent,
      },
    });

    const text = await response.text();
    const parsed = parseJsonSafe(text);

    logs.push(`Status check (${label}) responded with ${response.status}`);

    return {
      httpStatus: response.status,
      ok: response.ok,
      data: parsed.data ?? undefined,
      raw: parsed.data ? undefined : parsed.raw,
    };
  } catch (error) {
    logs.push(`Status check (${label}) failed: ${error.message}`);

    return {
      httpStatus: null,
      ok: false,
      error: error.message,
    };
  }
}

function parseJsonSafe(value) {
  if (value === undefined || value === null || value === '') {
    return { data: null, raw: '' };
  }

  try {
    return { data: JSON.parse(value) };
  } catch (error) {
    return { data: null, raw: value };
  }
}

function getCheckInMessage(status, data, raw) {
  if (status === 200) {
    if (data && typeof data === 'object') {
      if (typeof data.message === 'string') {
        return data.message;
      }
      if (data.type === 'success' || data.success === true) {
        return 'Check-in successful!';
      }
    }

    if (raw && /already/i.test(raw)) {
      return 'Already checked in today';
    }

    return 'Check-in completed';
  }

  if (status === 400) {
    return data?.message || 'Bad request - possibly already checked in or invalid request payload';
  }

  if (status === 401 || status === 403) {
    return 'Authentication failed - please check your SESSION_TOKEN or COOKIE values';
  }

  if (status === 429) {
    return 'Too many requests - please slow down the check-in frequency';
  }

  return `Check-in request returned status ${status}`;
}
