/**
 * External Government Portal Gateway (NIC IRP E-Invoice & E-Way Bill Portal).
 * Security:
 * - Reads API endpoints & credentials ONLY from process.env.
 * - Never exposes credentials/tokens/secrets to frontend clients.
 * - Never generates fake IRN, AckNo, QR codes, or E-Way Bill numbers.
 */

const getPortalIntegrationStatus = () => {
  const irpUrl = Boolean(process.env.IRP_API_BASE_URL && process.env.IRP_API_BASE_URL.trim());
  const irpAuth = Boolean(
    process.env.IRP_CLIENT_ID &&
      process.env.IRP_CLIENT_SECRET &&
      process.env.IRP_USERNAME &&
      process.env.IRP_PASSWORD
  );
  const ewbUrl = Boolean(process.env.EWB_API_BASE_URL && process.env.EWB_API_BASE_URL.trim());
  const ewbAuth = Boolean(
    process.env.EWB_CLIENT_ID &&
      process.env.EWB_CLIENT_SECRET &&
      process.env.EWB_USERNAME &&
      process.env.EWB_PASSWORD
  );

  return {
    irp: {
      configured: irpUrl && irpAuth,
      endpointConfigured: irpUrl,
      credentialsConfigured: irpAuth,
      status: irpUrl && irpAuth ? 'Connected' : 'Credentials Required',
      requiredEnvKeys: ['IRP_API_BASE_URL', 'IRP_CLIENT_ID', 'IRP_CLIENT_SECRET', 'IRP_USERNAME', 'IRP_PASSWORD'],
    },
    ewb: {
      configured: ewbUrl && ewbAuth,
      endpointConfigured: ewbUrl,
      credentialsConfigured: ewbAuth,
      status: ewbUrl && ewbAuth ? 'Connected' : 'Credentials Required',
      requiredEnvKeys: ['EWB_API_BASE_URL', 'EWB_CLIENT_ID', 'EWB_CLIENT_SECRET', 'EWB_USERNAME', 'EWB_PASSWORD'],
    },
  };
};

const callAuthorizedPortal = async ({ baseUrl, endpointPath, clientId, clientSecret, username, password, payload }) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}${endpointPath}`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'client-id': clientId,
        'client-secret': clientSecret,
        'user-name': username,
        password,
      },
      body: JSON.stringify(payload),
    });

    const text = await res.text();
    let json = {};
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
    if (!res.ok) {
      throw new Error(json?.message || json?.ErrorDetails?.[0]?.ErrorMessage || `Portal responded with HTTP ${res.status}`);
    }
    return json;
  } finally {
    clearTimeout(timeout);
  }
};

/**
 * Submit prepared IRP v1.1 JSON to authorized IRP API when credentials exist.
 */
const submitIrpEinvoice = async (irpPayload) => {
  const status = getPortalIntegrationStatus().irp;
  if (!status.configured) {
    return {
      submitted: false,
      reasonCode: 'CREDENTIALS_MISSING',
      message:
        'Authorized GST IRP API credentials are not configured on server (set IRP_API_BASE_URL, IRP_CLIENT_ID, IRP_CLIENT_SECRET, IRP_USERNAME, IRP_PASSWORD). Request payload has been validated and saved without generating any fake IRN.',
    };
  }

  try {
    const data = await callAuthorizedPortal({
      baseUrl: process.env.IRP_API_BASE_URL,
      endpointPath: '/eicore/v1.03/Invoice',
      clientId: process.env.IRP_CLIENT_ID,
      clientSecret: process.env.IRP_CLIENT_SECRET,
      username: process.env.IRP_USERNAME,
      password: process.env.IRP_PASSWORD,
      payload: irpPayload,
    });

    const irn = data?.Irn || data?.data?.Irn || '';
    const ackNo = String(data?.AckNo || data?.data?.AckNo || '');
    const ackDate = data?.AckDt || data?.data?.AckDt || null;
    const signedQrCode = data?.SignedQRCode || data?.data?.SignedQRCode || '';

    if (!irn) {
      return {
        submitted: false,
        reasonCode: 'PORTAL_REJECTED',
        message: data?.ErrorDetails?.[0]?.ErrorMessage || 'IRP API did not return an IRN.',
      };
    }

    return {
      submitted: true,
      irn,
      ackNo,
      ackDate: ackDate ? new Date(ackDate) : new Date(),
      signedQrCode,
    };
  } catch (err) {
    return {
      submitted: false,
      reasonCode: 'PORTAL_UNREACHABLE',
      message: err.message || 'Failed to contact authorized IRP API.',
    };
  }
};

/**
 * Cancel an IRN through authorized IRP API.
 */
const cancelIrpEinvoice = async ({ irn, cancelReason, cancelRemarks }) => {
  const status = getPortalIntegrationStatus().irp;
  if (!status.configured) {
    return {
      cancelledRemotely: false,
      reasonCode: 'CREDENTIALS_MISSING',
      message:
        'Authorized GST IRP API credentials are not configured. Cannot transmit IRN cancellation to NIC portal.',
    };
  }

  try {
    await callAuthorizedPortal({
      baseUrl: process.env.IRP_API_BASE_URL,
      endpointPath: '/eicore/v1.03/Invoice/Cancel',
      clientId: process.env.IRP_CLIENT_ID,
      clientSecret: process.env.IRP_CLIENT_SECRET,
      username: process.env.IRP_USERNAME,
      password: process.env.IRP_PASSWORD,
      payload: { Irn: irn, CnlRsn: cancelReason || '1', CnlRem: cancelRemarks || 'Cancelled' },
    });
    return { cancelledRemotely: true };
  } catch (err) {
    return { cancelledRemotely: false, reasonCode: 'PORTAL_UNREACHABLE', message: err.message };
  }
};

/**
 * Submit prepared E-Way Bill JSON to authorized NIC EWB API when credentials exist.
 */
const submitEwbGeneration = async (ewbPayload) => {
  const status = getPortalIntegrationStatus().ewb;
  if (!status.configured) {
    return {
      submitted: false,
      reasonCode: 'CREDENTIALS_MISSING',
      message:
        'Authorized E-Way Bill portal API credentials are not configured on server (set EWB_API_BASE_URL, EWB_CLIENT_ID, EWB_CLIENT_SECRET, EWB_USERNAME, EWB_PASSWORD). Payload validated and stored without generating any fake EWB number.',
    };
  }

  try {
    const data = await callAuthorizedPortal({
      baseUrl: process.env.EWB_API_BASE_URL,
      endpointPath: '/ewayapi/v1.03/ewayapi',
      clientId: process.env.EWB_CLIENT_ID,
      clientSecret: process.env.EWB_CLIENT_SECRET,
      username: process.env.EWB_USERNAME,
      password: process.env.EWB_PASSWORD,
      payload: ewbPayload,
    });

    const ewayBillNumber = String(data?.ewayBillNo || data?.data?.ewayBillNo || '');
    const ewayBillDate = data?.ewayBillDate || data?.data?.ewayBillDate || null;
    const validUntil = data?.validUpto || data?.data?.validUpto || null;

    if (!ewayBillNumber) {
      return {
        submitted: false,
        reasonCode: 'PORTAL_REJECTED',
        message: data?.message || 'E-Way Bill portal did not return an EWB number.',
      };
    }

    return {
      submitted: true,
      ewayBillNumber,
      ewayBillDate: ewayBillDate ? new Date(ewayBillDate) : new Date(),
      validUntil: validUntil ? new Date(validUntil) : null,
    };
  } catch (err) {
    return {
      submitted: false,
      reasonCode: 'PORTAL_UNREACHABLE',
      message: err.message || 'Failed to contact authorized E-Way Bill portal API.',
    };
  }
};

module.exports = {
  getPortalIntegrationStatus,
  submitIrpEinvoice,
  cancelIrpEinvoice,
  submitEwbGeneration,
};
