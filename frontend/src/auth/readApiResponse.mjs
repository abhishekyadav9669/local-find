export async function readApiResponse(response) {
  const type = (response.headers.get('content-type') || '').toLowerCase();
  let data = null;
  if (type.includes('/json') || type.includes('+json')) {
    try { data = await response.json(); } catch (error) {
      if (error.name === 'AbortError') throw error;
    }
  }
  if (!response.ok || (data === null && response.status !== 204)) {
    const message = response.status === 401
      ? 'Please sign in to continue.'
      : 'The server could not complete this request. Try again.';
    const error = new Error(typeof data?.message === 'string' ? data.message : message);
    error.status = response.ok ? 502 : response.status;
    throw error;
  }
  return data;
}
