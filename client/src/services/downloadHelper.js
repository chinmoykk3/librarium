function extractFilenameFromHeader(headerValue, fallbackFilename) {
  if (!headerValue) return fallbackFilename;
  const utf8Match = /filename\*=UTF-8''([^;\s]+)/i.exec(headerValue);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      return utf8Match[1];
    }
  }
  const plainMatch = /filename="?([^";\n]+)"?/i.exec(headerValue);
  if (plainMatch?.[1]) {
    return plainMatch[1].trim();
  }
  return fallbackFilename;
}

async function handleBlobResponse(response, fallbackFilename) {
  const contentType = response.headers?.["content-type"] || "";
  if (
    contentType.includes("application/json") &&
    response.data instanceof Blob
  ) {
    const text = await response.data.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
    const message =
      parsed?.error?.message ||
      parsed?.message ||
      "Unable to download requested file";
    const err = new Error(message);
    err.parsedMessage = message;
    throw err;
  }

  const disposition = response.headers?.["content-disposition"];
  const filename = extractFilenameFromHeader(disposition, fallbackFilename);
  const blob =
    response.data instanceof Blob
      ? response.data
      : new Blob([response.data], {
          type: contentType || "application/octet-stream",
        });

  const objectUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(objectUrl);

  return filename;
}

async function parseBlobError(err) {
  if (err?.response?.data instanceof Blob) {
    try {
      const text = await err.response.data.text();
      const parsed = JSON.parse(text);
      err.parsedMessage =
        parsed?.error?.message || parsed?.message || err.message;
    } catch {
      // Ignore JSON parse failure for non-JSON error blob
    }
  }
  throw err;
}

export async function downloadBlobFromApi(
  client,
  url,
  fallbackFilename,
  config = {}
) {
  try {
    const response = await client.get(url, {
      ...config,
      responseType: "blob",
    });
    return await handleBlobResponse(response, fallbackFilename);
  } catch (err) {
    return await parseBlobError(err);
  }
}

export async function downloadBlobPostFromApi(
  client,
  url,
  data,
  fallbackFilename,
  config = {}
) {
  try {
    const response = await client.post(url, data, {
      ...config,
      responseType: "blob",
    });
    return await handleBlobResponse(response, fallbackFilename);
  } catch (err) {
    return await parseBlobError(err);
  }
}
