import { getZohoAccessToken } from './zoho';

export async function uploadToZFS(fileBuffer: Buffer, fileName: string, accessToken: string): Promise<string> {
  const formData = new FormData();
  const blob = new Blob([new Uint8Array(fileBuffer)], { type: 'application/octet-stream' });
  formData.append('file', blob, fileName);

  const res = await fetch('https://www.zohoapis.com/crm/v8/files', {
    method: 'POST',
    headers: { Authorization: `Zoho-oauthtoken ${accessToken}` },
    body: formData,
  });
  const data = await res.json();
  const fileId = data.data?.[0]?.details?.id;
  if (!fileId) throw new Error(`ZFS upload failed: ${JSON.stringify(data)}`);
  return fileId as string;
}

export async function uploadBase64ToZFS(fileBase64: string, fileName: string): Promise<string> {
  const accessToken = await getZohoAccessToken();
  const buffer = Buffer.from(fileBase64, 'base64');
  return uploadToZFS(buffer, fileName, accessToken);
}
