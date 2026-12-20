import { useEffect, useState } from "react";
import QRCode from "react-qr-code";
import Swal from "sweetalert2";
import { toast } from "react-toastify";
import {
  TbPlugConnected,
  TbShieldLock,
  TbWebhook,
  TbFileCode,
  TbTerminal2,
  TbUserCheck,
  TbSparkles,
  TbActivity,
  TbDownload,
  TbUpload,
  TbTrash,
  TbRefresh,
  TbCheck,
  TbCopy,
  TbSearch,
  TbQrcode,
  TbTrendingUp,
  TbKey,
  TbPlus,
  TbSend,
  TbAlertSquare,
  TbScan,
  TbDatabase,
  TbLock,
  TbLockOpen,
} from "react-icons/tb";

import MainLayout from "../layouts/MainLayout";
import { extractErrorMessage } from "../api/axios";
import { getMembers, getV1Members } from "../services/memberService";
import {
  getMfaStatus,
  setupMfa,
  verifyMfa,
  disableMfa,
  getPublicSsoProviders,
  getTelemetry,
  getSsoProviders,
  createSsoProvider,
  toggleSsoProvider,
  getWebhooks,
  createWebhook,
  toggleWebhook,
  deleteWebhook,
  testWebhook,
  exportDublinCore,
  exportMarc21,
  importCatalogStandards,
  sendSip2Message,
  getComplianceRequests,
  exportMemberComplianceData,
  anonymizeMemberPii,
  smartSearchBooks,
  parseOcrIsbn,
  getDemandForecast,
} from "../services/phase4Service";

const TABS = [
  { id: "observability", label: "Observability & Auth", icon: TbActivity },
  { id: "webhooks", label: "Webhooks", icon: TbWebhook },
  { id: "standards", label: "MARC21 & SIP2", icon: TbFileCode },
  { id: "compliance", label: "DPDP Compliance", icon: TbUserCheck },
  { id: "ai", label: "Smart Search & AI", icon: TbSparkles },
];

const WEBHOOK_EVENT_OPTIONS = [
  "CIRCULATION_ISSUE",
  "CIRCULATION_RETURN",
  "FINE_PAID",
  "HOLD_PROMOTED",
  "BOOK_CREATED",
  "MEMBER_ANONYMIZED",
];

const SAMPLE_MARC21_PAYLOAD = JSON.stringify(
  [
    {
      leader: "00000nam a2200000 i 4500",
      fields: [
        { "001": "9780134685991" },
        { "020": { ind1: " ", ind2: " ", subfields: [{ a: "9780134685991" }] } },
        { "100": { ind1: "1", ind2: " ", subfields: [{ a: "Joshua Bloch" }] } },
        {
          "245": {
            ind1: "1",
            ind2: "0",
            subfields: [{ a: "Effective Java (3rd Edition)" }],
          },
        },
        {
          "260": {
            ind1: " ",
            ind2: " ",
            subfields: [{ b: "Addison-Wesley" }, { c: "2018" }],
          },
        },
        { "650": { ind1: " ", ind2: "0", subfields: [{ a: "Software Engineering" }] } },
      ],
    },
  ],
  null,
  2
);

const SAMPLE_DUBLIN_CORE_PAYLOAD = `<?xml version="1.0" encoding="UTF-8"?>
<oai_dc:dcCollection xmlns:oai_dc="http://www.openarchives.org/OAI/2.0/oai_dc/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <oai_dc:dc>
    <dc:title>Designing Data-Intensive Applications</dc:title>
    <dc:creator>Martin Kleppmann</dc:creator>
    <dc:subject>Distributed Systems</dc:subject>
    <dc:identifier>9781449373320</dc:identifier>
    <dc:publisher>O'Reilly Media</dc:publisher>
    <dc:language>en</dc:language>
  </oai_dc:dc>
</oai_dc:dcCollection>`;

const SAMPLE_OCR_TEXT = `LIBRARIUM CATALOGING INTAKE SCAN
Title: Clean Architecture — A Craftsman's Guide
ISBN-13: 978-0-13-449416-6
Legacy Print ISBN-10: 0-13-235088-2
Invalid Check Digit Candidate: 978-0-13-449416-9`;

const inputClass =
  "w-full h-9 px-3 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#2563EB] focus:outline-none";

const labelClass =
  "block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] mb-1.5";

const primaryBtnClass =
  "h-9 px-4 rounded-[4px] bg-[#1D4ED8] dark:bg-[#2563EB] hover:bg-[#1E40AF] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";

const secondaryBtnClass =
  "h-9 px-3.5 rounded-[4px] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] border border-[var(--border-strong)] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";

const dangerBtnClass =
  "h-9 px-3.5 rounded-[4px] bg-[#991B1B] hover:bg-[#B91C1C] text-white border border-[#DC2626]/40 text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";

function StatusTag({ variant = "neutral", children }) {
  const styles = {
    success:
      "border-[#BBF7D0] dark:border-[#065F46] bg-[#F0FDF4] dark:bg-[#064E3B]/30 text-[#15803D] dark:text-[#34D399]",
    successDot: "bg-[#15803D] dark:bg-[#34D399]",
    warning:
      "border-[#FDE68A] dark:border-[#78350F] bg-[#FFFBEB] dark:bg-[#451A03]/30 text-[#B45309] dark:text-[#FBBF24]",
    warningDot: "bg-[#B45309] dark:bg-[#FBBF24]",
    danger:
      "border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#450A0A]/30 text-[#B91C1C] dark:text-[#F87171]",
    dangerDot: "bg-[#B91C1C] dark:bg-[#F87171]",
    neutral:
      "border-[#CBD5E1] dark:border-[#334155] bg-[#F1F5F9] dark:bg-[#1E293B] text-[#334155] dark:text-[#CBD5E1]",
    neutralDot: "bg-[#64748B] dark:bg-[#94A3B8]",
    info:
      "border-[#BFDBFE] dark:border-[#1E3A8A] bg-[#EFF6FF] dark:bg-[#172554]/40 text-[#1D4ED8] dark:text-[#93C5FD]",
    infoDot: "bg-[#1D4ED8] dark:bg-[#60A5FA]",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-0.5 text-[11px] font-medium tracking-[0.03em] ${
        styles[variant] || styles.neutral
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-[1px] ${
          styles[`${variant}Dot`] || styles.neutralDot
        }`}
      />
      <span>{children}</span>
    </span>
  );
}

function normalizeList(raw, fallbackKey = "items") {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") {
    if (Array.isArray(raw[fallbackKey])) return raw[fallbackKey];
    if (Array.isArray(raw.items)) return raw.items;
    if (Array.isArray(raw.rows)) return raw.rows;
  }
  return [];
}

function formatDateTime(val) {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toISOString().replace("T", " ").slice(0, 19);
}

function Ecosystem() {
  const [tab, setTab] = useState("observability");

  // Observability & Auth state
  const [telemetry, setTelemetry] = useState(null);
  const [ssoProviders, setSsoProviders] = useState([]);
  const [publicSsoCount, setPublicSsoCount] = useState(0);
  const [mfaStatus, setMfaStatus] = useState({ enabled: false, verified_at: null });
  const [mfaSetupData, setMfaSetupData] = useState(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaBusy, setMfaBusy] = useState(false);
  const [ssoForm, setSsoForm] = useState({
    code: "",
    name: "",
    issuer_url: "",
    client_id: "",
    authorization_endpoint: "",
    token_endpoint: "",
    jwks_uri: "",
    auto_provision_role: "Student",
  });
  const [ssoSubmitting, setSsoSubmitting] = useState(false);

  // Webhooks state
  const [webhooks, setWebhooks] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [webhookForm, setWebhookForm] = useState({
    name: "",
    target_url: "",
    secret_key: "",
    events: ["CIRCULATION_ISSUE", "FINE_PAID"],
  });
  const [webhookBusyId, setWebhookBusyId] = useState(null);
  const [creatingWebhook, setCreatingWebhook] = useState(false);

  // MARC21 & SIP2 state
  const [importFormat, setImportFormat] = useState("MARC21_JSON");
  const [importPayload, setImportPayload] = useState("");
  const [importResult, setImportResult] = useState(null);
  const [importingStandards, setImportingStandards] = useState(false);
  const [exportingType, setExportingType] = useState("");
  const [sip2Message, setSip2Message] = useState(
    "6300120261220    093000          AOlibrarium|AA0001|AC|AD|"
  );
  const [sip2Logs, setSip2Logs] = useState([]);
  const [sendingSip2, setSendingSip2] = useState(false);

  // DPDP Compliance state
  const [members, setMembers] = useState([]);
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [anonymizeNotes, setAnonymizeNotes] = useState("");
  const [complianceRequests, setComplianceRequests] = useState([]);
  const [exportedBundle, setExportedBundle] = useState(null);
  const [complianceBusy, setComplianceBusy] = useState(false);

  // Smart Search, OCR & Forecasting state
  const [smartQuery, setSmartQuery] = useState("");
  const [smartResults, setSmartResults] = useState([]);
  const [smartMeta, setSmartMeta] = useState(null);
  const [searchingSmart, setSearchingSmart] = useState(false);
  const [ocrText, setOcrText] = useState("");
  const [ocrResult, setOcrResult] = useState(null);
  const [parsingOcr, setParsingOcr] = useState(false);
  const [forecastRows, setForecastRows] = useState([]);
  const [loadingForecast, setLoadingForecast] = useState(false);

  const applyWebhooksPayload = (res) => {
    if (Array.isArray(res)) {
      setWebhooks(res);
      setDeliveries([]);
      return;
    }
    const list = normalizeList(res, "webhooks");
    const deliv = Array.isArray(res?.deliveries)
      ? res.deliveries
      : Array.isArray(res?.recent_deliveries)
        ? res.recent_deliveries
        : [];
    setWebhooks(list);
    setDeliveries(deliv);
  };

  useEffect(() => {
    let active = true;

    const init = async () => {
      try {
        const [
          telRes,
          ssoRes,
          pubSsoRes,
          mfaRes,
          whRes,
          compRes,
          forecastRes,
          memRes,
        ] = await Promise.all([
          getTelemetry().catch(() => null),
          getSsoProviders().catch(() => []),
          getPublicSsoProviders().catch(() => []),
          getMfaStatus().catch(() => ({ enabled: false, verified_at: null })),
          getWebhooks().catch(() => ({ webhooks: [], deliveries: [] })),
          getComplianceRequests().catch(() => []),
          getDemandForecast().catch(() => []),
          getV1Members({ limit: 100 }).catch(async () => {
            const legacy = await getMembers().catch(() => ({ data: [] }));
            return legacy?.data?.data ?? legacy?.data ?? [];
          }),
        ]);

        if (!active) return;

        setTelemetry(telRes);
        setSsoProviders(normalizeList(ssoRes, "providers"));
        setPublicSsoCount(normalizeList(pubSsoRes, "providers").length);
        setMfaStatus(mfaRes || { enabled: false, verified_at: null });

        if (Array.isArray(whRes)) {
          setWebhooks(whRes);
          setDeliveries([]);
        } else {
          setWebhooks(normalizeList(whRes, "webhooks"));
          setDeliveries(
            Array.isArray(whRes?.deliveries)
              ? whRes.deliveries
              : Array.isArray(whRes?.recent_deliveries)
                ? whRes.recent_deliveries
                : []
          );
        }

        setComplianceRequests(normalizeList(compRes, "requests"));
        setForecastRows(normalizeList(forecastRes, "recommendations"));

        const memList = normalizeList(memRes, "members");
        setMembers(memList);
        if (memList[0]?.id) {
          setSelectedMemberId(String(memList[0].id));
        }
        const firstCode = memList[0]?.member_code || memList[0]?.code;
        if (firstCode) {
          setSip2Message(
            `6300120261220    093000          AOlibrarium|AA${firstCode}|AC|AD|`
          );
        }
      } catch (err) {
        console.error(err);
      }
    };

    init();
    return () => {
      active = false;
    };
  }, []);

  const reloadTelemetryAndSso = async () => {
    const [telRes, ssoRes, pubSsoRes] = await Promise.all([
      getTelemetry().catch(() => null),
      getSsoProviders().catch(() => []),
      getPublicSsoProviders().catch(() => []),
    ]);
    if (telRes) setTelemetry(telRes);
    setSsoProviders(normalizeList(ssoRes, "providers"));
    setPublicSsoCount(normalizeList(pubSsoRes, "providers").length);
  };

  const reloadWebhooks = async () => {
    const whRes = await getWebhooks().catch(() => ({ webhooks: [], deliveries: [] }));
    applyWebhooksPayload(whRes);
  };

  const reloadCompliance = async () => {
    const [compRes, memRes] = await Promise.all([
      getComplianceRequests().catch(() => []),
      getV1Members({ limit: 100 }).catch(async () => {
        const legacy = await getMembers().catch(() => ({ data: [] }));
        return legacy?.data?.data ?? legacy?.data ?? [];
      }),
    ]);
    setComplianceRequests(normalizeList(compRes, "requests"));
    setMembers(normalizeList(memRes, "members"));
  };

  const copyText = async (value, label = "Value") => {
    try {
      await navigator.clipboard.writeText(String(value || ""));
      toast.success(`${label} copied to clipboard`);
    } catch {
      toast.error("Unable to copy to clipboard");
    }
  };

  // --- Tab 1 Handlers ---
  const handleCreateSso = async (e) => {
    e.preventDefault();
    if (
      !ssoForm.code.trim() ||
      !ssoForm.name.trim() ||
      !ssoForm.issuer_url.trim() ||
      !ssoForm.client_id.trim()
    ) {
      toast.error("Provider code, name, issuer URL, and client ID are required");
      return;
    }
    try {
      setSsoSubmitting(true);
      await createSsoProvider({
        ...ssoForm,
        code: ssoForm.code.trim().toUpperCase(),
        name: ssoForm.name.trim(),
        issuer_url: ssoForm.issuer_url.trim(),
        client_id: ssoForm.client_id.trim(),
        authorization_endpoint: ssoForm.authorization_endpoint.trim(),
        token_endpoint: ssoForm.token_endpoint.trim(),
        jwks_uri: ssoForm.jwks_uri.trim(),
      });
      toast.success("SSO identity provider registered");
      setSsoForm({
        code: "",
        name: "",
        issuer_url: "",
        client_id: "",
        authorization_endpoint: "",
        token_endpoint: "",
        jwks_uri: "",
        auto_provision_role: "Student",
      });
      await reloadTelemetryAndSso();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to create SSO provider"));
    } finally {
      setSsoSubmitting(false);
    }
  };

  const handleToggleSso = async (provider) => {
    try {
      await toggleSsoProvider(provider.id);
      toast.success(
        `${provider.name} ${provider.is_active ? "disabled" : "enabled"}`
      );
      await reloadTelemetryAndSso();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to toggle SSO provider"));
    }
  };

  const handleSetupMfa = async () => {
    try {
      setMfaBusy(true);
      const data = await setupMfa();
      setMfaSetupData(data);
      setMfaCode("");
      toast.info("TOTP secret generated. Scan or enter key, then verify a 6-digit code.");
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to initialize MFA setup"));
    } finally {
      setMfaBusy(false);
    }
  };

  const handleVerifyMfa = async (e) => {
    e.preventDefault();
    if (!mfaCode.trim()) {
      toast.error("Enter the 6-digit TOTP verification code");
      return;
    }
    try {
      setMfaBusy(true);
      await verifyMfa(mfaCode.trim());
      const st = await getMfaStatus().catch(() => ({ enabled: true }));
      setMfaStatus(st || { enabled: true });
      setMfaCode("");
      toast.success("Two-factor authentication enabled");
    } catch (err) {
      toast.error(extractErrorMessage(err, "Invalid TOTP verification code"));
    } finally {
      setMfaBusy(false);
    }
  };

  const handleDisableMfa = async (e) => {
    e.preventDefault();
    if (!mfaCode.trim()) {
      toast.error("Enter a current TOTP code or backup code to disable 2FA");
      return;
    }
    try {
      setMfaBusy(true);
      await disableMfa(mfaCode.trim());
      const st = await getMfaStatus().catch(() => ({ enabled: false }));
      setMfaStatus(st || { enabled: false, verified_at: null });
      setMfaSetupData(null);
      setMfaCode("");
      toast.success("Two-factor authentication disabled");
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to disable 2FA"));
    } finally {
      setMfaBusy(false);
    }
  };

  // --- Tab 2 Handlers ---
  const toggleWebhookEvent = (evName) => {
    setWebhookForm((prev) => {
      const exists = prev.events.includes(evName);
      return {
        ...prev,
        events: exists
          ? prev.events.filter((x) => x !== evName)
          : [...prev.events, evName],
      };
    });
  };

  const handleCreateWebhook = async (e) => {
    e.preventDefault();
    if (!webhookForm.name.trim() || !webhookForm.target_url.trim()) {
      toast.error("Webhook name and target URL are required");
      return;
    }
    if (webhookForm.events.length === 0) {
      toast.error("Select at least one subscribed event");
      return;
    }
    try {
      setCreatingWebhook(true);
      await createWebhook({
        name: webhookForm.name.trim(),
        target_url: webhookForm.target_url.trim(),
        secret_key: webhookForm.secret_key.trim() || undefined,
        events: webhookForm.events,
      });
      toast.success("Outbound webhook registered");
      setWebhookForm({
        name: "",
        target_url: "",
        secret_key: "",
        events: ["CIRCULATION_ISSUE", "FINE_PAID"],
      });
      await reloadWebhooks();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to create webhook"));
    } finally {
      setCreatingWebhook(false);
    }
  };

  const handleTestWebhook = async (wh) => {
    try {
      setWebhookBusyId(wh.id);
      const delivery = await testWebhook(wh.id);
      if (delivery?.status === "DELIVERED") {
        toast.success(`Test ping delivered (HTTP ${delivery?.http_status || 200})`);
      } else {
        toast.warning(
          `Test ping recorded as ${delivery?.status || "FAILED"}${
            delivery?.http_status ? ` (HTTP ${delivery.http_status})` : ""
          }`
        );
      }
      await reloadWebhooks();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Webhook test ping failed"));
    } finally {
      setWebhookBusyId(null);
    }
  };

  const handleToggleWebhook = async (wh) => {
    try {
      setWebhookBusyId(wh.id);
      await toggleWebhook(wh.id);
      toast.success(`${wh.name} ${wh.is_active ? "paused" : "activated"}`);
      await reloadWebhooks();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to toggle webhook"));
    } finally {
      setWebhookBusyId(null);
    }
  };

  const handleDeleteWebhook = async (wh) => {
    const confirm = await Swal.fire({
      title: "Delete Outbound Webhook?",
      text: `Remove "${wh.name}" and its delivery ledger history?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Delete Webhook",
    });
    if (!confirm.isConfirmed) return;

    try {
      setWebhookBusyId(wh.id);
      await deleteWebhook(wh.id);
      toast.success("Webhook deleted");
      await reloadWebhooks();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to delete webhook"));
    } finally {
      setWebhookBusyId(null);
    }
  };

  // --- Tab 3 Handlers ---
  const handleExportStandard = async (kind) => {
    try {
      setExportingType(kind);
      if (kind === "dc") {
        const filename = await exportDublinCore();
        toast.success(`Downloaded ${filename}`);
      } else {
        const filename = await exportMarc21();
        toast.success(`Downloaded ${filename}`);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to export catalog standard"));
    } finally {
      setExportingType("");
    }
  };

  const handleStandardFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setImportPayload(text);
      if (file.name.toLowerCase().endsWith(".xml")) {
        setImportFormat("DUBLIN_CORE_XML");
      } else if (file.name.toLowerCase().endsWith(".json")) {
        setImportFormat("MARC21_JSON");
      }
      toast.info(`Loaded ${file.name} into import editor`);
    } catch {
      toast.error("Unable to read uploaded file");
    }
  };

  const handleImportStandards = async (e) => {
    e.preventDefault();
    if (!importPayload.trim()) {
      toast.error("Paste or upload a MARC21 JSON or Dublin Core XML payload");
      return;
    }
    try {
      setImportingStandards(true);
      let parsedPayload = importPayload.trim();
      if (importFormat === "MARC21_JSON") {
        try {
          parsedPayload = JSON.parse(parsedPayload);
        } catch {
          toast.error("Invalid JSON syntax for MARC21 payload");
          setImportingStandards(false);
          return;
        }
      }
      const res = await importCatalogStandards({
        format: importFormat,
        payload: parsedPayload,
      });
      setImportResult(res);
      toast.success(
        `Standards import complete: ${res?.imported ?? 0} imported, ${res?.skipped ?? 0} skipped`
      );
    } catch (err) {
      toast.error(extractErrorMessage(err, "Standards import failed"));
    } finally {
      setImportingStandards(false);
    }
  };

  const applySip2Preset = (presetType) => {
    const sampleMember =
      members.find((m) => m.member_code || m.code)?.member_code ||
      members[0]?.code ||
      "0001";
    const stamp = "20261220    093000";
    const presets = {
      "63": `63001${stamp}          AOlibrarium|AA${sampleMember}|AC|AD|`,
      "17": `17${stamp}AOlibrarium|ABBC-0001|AC|`,
      "93": "9300CNkiosk1|COsecret|CPdesk1|",
      "11": `11YN${stamp}                  AOlibrarium|AA${sampleMember}|ABBC-0001|AC|`,
      "09": `09N${stamp}                  APdesk1|AOlibrarium|ABBC-0001|AC|`,
    };
    setSip2Message(presets[presetType] || presets["63"]);
  };

  const handleSendSip2 = async (e) => {
    e.preventDefault();
    if (!sip2Message.trim()) {
      toast.error("Enter a pipe-delimited SIP2 message");
      return;
    }
    try {
      setSendingSip2(true);
      const res = await sendSip2Message(sip2Message.trim());
      setSip2Logs((prev) => [
        {
          id: Date.now(),
          timestamp: new Date().toISOString().slice(11, 19),
          request: sip2Message.trim(),
          response: res,
        },
        ...prev.slice(0, 9),
      ]);
    } catch (err) {
      toast.error(extractErrorMessage(err, "SIP2 command execution failed"));
    } finally {
      setSendingSip2(false);
    }
  };

  // --- Tab 4 Handlers ---
  const handleExportPatronData = async () => {
    if (!selectedMemberId) {
      toast.error("Select a patron first");
      return;
    }
    try {
      setComplianceBusy(true);
      const data = await exportMemberComplianceData(selectedMemberId);
      setExportedBundle(data);
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `DPDP_Patron_Export_${selectedMemberId}_${new Date()
        .toISOString()
        .slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Portable patron JSON exported and logged");
      await reloadCompliance();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to export patron data"));
    } finally {
      setComplianceBusy(false);
    }
  };

  const handleAnonymizePatron = async () => {
    if (!selectedMemberId) {
      toast.error("Select a patron first");
      return;
    }
    const target = members.find((m) => String(m.id) === String(selectedMemberId));
    const confirm = await Swal.fire({
      title: "Anonymize Patron PII?",
      text: `Permanently scrub name, email, phone, and revoke active cards for "${
        target?.full_name || `#${selectedMemberId}`
      }"? Blocked automatically if active borrowings or unpaid fines exist.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Confirm Erasure",
    });
    if (!confirm.isConfirmed) return;

    try {
      setComplianceBusy(true);
      await anonymizeMemberPii(
        selectedMemberId,
        anonymizeNotes.trim() || "DPDP / GDPR right-to-erasure request"
      );
      toast.success("Patron PII anonymized and active cards revoked");
      setAnonymizeNotes("");
      await reloadCompliance();
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Compliance Erasure Blocked",
        text: extractErrorMessage(
          err,
          "Cannot anonymize patron while active loans or unpaid fines exist."
        ),
      });
    } finally {
      setComplianceBusy(false);
    }
  };

  // --- Tab 5 Handlers ---
  const handleSmartSearch = async (e) => {
    e.preventDefault();
    if (!smartQuery.trim()) {
      toast.error("Enter a search query (typos supported)");
      return;
    }
    try {
      setSearchingSmart(true);
      const res = await smartSearchBooks(smartQuery.trim());
      if (Array.isArray(res)) {
        setSmartResults(res);
        setSmartMeta(null);
      } else {
        setSmartResults(normalizeList(res, "results"));
        setSmartMeta(res);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, "Smart search failed"));
    } finally {
      setSearchingSmart(false);
    }
  };

  const handleParseOcr = async (e) => {
    e.preventDefault();
    if (!ocrText.trim()) {
      toast.error("Paste OCR text containing candidate ISBNs");
      return;
    }
    try {
      setParsingOcr(true);
      const res = await parseOcrIsbn(ocrText);
      setOcrResult(res);
    } catch (err) {
      toast.error(extractErrorMessage(err, "OCR ISBN extraction failed"));
    } finally {
      setParsingOcr(false);
    }
  };

  const reloadForecast = async () => {
    try {
      setLoadingForecast(true);
      const res = await getDemandForecast();
      setForecastRows(normalizeList(res, "recommendations"));
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to refresh demand forecast"));
    } finally {
      setLoadingForecast(false);
    }
  };

  const metrics = telemetry?.metrics || telemetry || {};
  const dbSnapshot = telemetry?.database || {};
  const totalRequests = metrics.totalRequests ?? metrics.total_requests ?? 0;
  const errorRequests = metrics.errorRequests ?? metrics.error_requests ?? 0;
  const avgDurationMs = metrics.avgDurationMs ?? metrics.avg_duration_ms ?? 0;
  const p95ApproxMs = metrics.p95ApproxMs ?? metrics.p95_approx_ms ?? 0;

  return (
    <MainLayout>
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-6 border-b border-[var(--border-hairline)]">
        <div>
          <div className="flex items-center gap-2">
            <TbPlugConnected
              size={20}
              strokeWidth={1.6}
              className="text-[#1D4ED8] dark:text-[#2563EB]"
            />
            <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
              Ecosystem, Standards &amp; Governance
            </h1>
          </div>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            Observability telemetry, OIDC/2FA security, signed webhooks, MARC21/SIP2 interoperability, DPDP compliance, and demand analytics
          </p>
        </div>

        {/* Tab Bar */}
        <div className="flex flex-wrap items-center rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5 gap-0.5">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`h-8 px-3 rounded-[2px] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? "bg-[#1D4ED8] dark:bg-[#2563EB] text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                }`}
              >
                <Icon size={15} strokeWidth={1.6} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: OBSERVABILITY & AUTH */}
      {tab === "observability" && (
        <div className="space-y-6">
          {/* Telemetry KPI Strip */}
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
              Live Request Telemetry &amp; Store Counts
            </h2>
            <button
              type="button"
              onClick={reloadTelemetryAndSso}
              className={secondaryBtnClass}
            >
              <TbRefresh size={15} strokeWidth={1.6} />
              <span>Refresh Telemetry</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                  Total Requests
                </span>
                <TbActivity
                  size={18}
                  strokeWidth={1.6}
                  className="text-[var(--text-muted)]"
                />
              </div>
              <p className="mt-2 text-[28px] leading-[34px] font-semibold tracking-[-0.02em] tabular-nums text-[var(--text-primary)]">
                {Number(totalRequests).toLocaleString()}
              </p>
              <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                In-process HTTP request counter
              </p>
            </div>

            <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] border-l-2 border-l-[#DC2626] rounded-[6px] p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                  Error Responses
                </span>
                <TbAlertSquare
                  size={18}
                  strokeWidth={1.6}
                  className="text-[#DC2626]"
                />
              </div>
              <p className="mt-2 text-[28px] leading-[34px] font-semibold tracking-[-0.02em] tabular-nums text-[var(--text-primary)]">
                {Number(errorRequests).toLocaleString()}
              </p>
              <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                4xx / 5xx tracked responses
              </p>
            </div>

            <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                  Avg Latency
                </span>
                <TbTrendingUp
                  size={18}
                  strokeWidth={1.6}
                  className="text-[var(--text-muted)]"
                />
              </div>
              <p className="mt-2 text-[28px] leading-[34px] font-semibold tracking-[-0.02em] tabular-nums text-[var(--text-primary)]">
                {Number(avgDurationMs).toFixed(1)}{" "}
                <span className="text-[14px] font-normal text-[var(--text-muted)]">
                  ms
                </span>
              </p>
              <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                Mean API handler duration
              </p>
            </div>

            <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                  P95 Latency
                </span>
                <TbDatabase
                  size={18}
                  strokeWidth={1.6}
                  className="text-[var(--text-muted)]"
                />
              </div>
              <p className="mt-2 text-[28px] leading-[34px] font-semibold tracking-[-0.02em] tabular-nums text-[var(--text-primary)]">
                {Number(p95ApproxMs).toFixed(1)}{" "}
                <span className="text-[14px] font-normal text-[var(--text-muted)]">
                  ms
                </span>
              </p>
              <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                95th percentile bucket estimate
              </p>
            </div>
          </div>

          {/* Database Counts Strip */}
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: "Catalog Books", value: dbSnapshot.books ?? 0 },
              { label: "Registered Members", value: dbSnapshot.members ?? 0 },
              { label: "Borrowing Records", value: dbSnapshot.borrowings ?? 0 },
              { label: "Unpaid Fines", value: dbSnapshot.unpaid_fines ?? 0 },
              { label: "Active Webhooks", value: dbSnapshot.active_webhooks ?? 0 },
              { label: "Public SSO Providers", value: publicSsoCount },
            ].map((item) => (
              <div key={item.label} className="border-l border-[var(--border-hairline)] pl-3 first:border-l-0 first:pl-0">
                <p className="text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-muted)]">
                  {item.label}
                </p>
                <p className="mt-1 text-[18px] font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                  {Number(item.value).toLocaleString()}
                </p>
              </div>
            ))}
          </div>

          {/* Personal 2FA/TOTP + SSO Providers Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Personal 2FA Widget */}
            <div className="xl:col-span-5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
                <div className="flex items-center gap-2">
                  <TbShieldLock
                    size={18}
                    strokeWidth={1.6}
                    className="text-[#1D4ED8] dark:text-[#2563EB]"
                  />
                  <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                    Personal Account 2FA / TOTP
                  </h3>
                </div>
                <StatusTag variant={mfaStatus?.enabled ? "success" : "neutral"}>
                  {mfaStatus?.enabled ? "Enabled" : "Disabled"}
                </StatusTag>
              </div>

              {mfaStatus?.verified_at && (
                <p className="text-[12px] text-[var(--text-secondary)]">
                  Last verified:{" "}
                  <span className="font-mono">
                    {formatDateTime(mfaStatus.verified_at)}
                  </span>
                </p>
              )}

              {!mfaStatus?.enabled ? (
                <div className="space-y-4">
                  <p className="text-[13px] text-[var(--text-secondary)]">
                    Enroll an RFC 6238 authenticator app (Google Authenticator, 1Password, or Authy) to protect your operator credentials.
                  </p>
                  <button
                    type="button"
                    disabled={mfaBusy}
                    onClick={handleSetupMfa}
                    className={primaryBtnClass}
                  >
                    <TbKey size={16} strokeWidth={1.6} />
                    <span>
                      {mfaSetupData ? "Regenerate TOTP Secret" : "Initialize 2FA Setup"}
                    </span>
                  </button>

                  {mfaSetupData && (
                    <div className="space-y-4 pt-3 border-t border-[var(--border-hairline)]">
                      {mfaSetupData.otpauth_uri && (
                        <div className="flex flex-col sm:flex-row items-start gap-4">
                          <div className="bg-white p-2.5 rounded-[4px] border border-[var(--border-strong)] shrink-0">
                            <QRCode value={mfaSetupData.otpauth_uri} size={112} />
                          </div>
                          <div className="min-w-0 flex-1 space-y-2">
                            <div>
                              <span className={labelClass}>Base32 Secret</span>
                              <div className="flex items-center gap-2">
                                <code className="flex-1 px-2.5 py-1.5 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-hairline)] font-mono text-[12px] text-[var(--text-primary)] break-all">
                                  {mfaSetupData.secret}
                                </code>
                                <button
                                  type="button"
                                  onClick={() => copyText(mfaSetupData.secret, "TOTP secret")}
                                  className={secondaryBtnClass}
                                >
                                  <TbCopy size={15} strokeWidth={1.6} />
                                </button>
                              </div>
                            </div>
                            <div>
                              <span className={labelClass}>OTPAuth URI</span>
                              <div className="flex items-center gap-2">
                                <code className="flex-1 px-2.5 py-1.5 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-hairline)] font-mono text-[11px] text-[var(--text-secondary)] truncate">
                                  {mfaSetupData.otpauth_uri}
                                </code>
                                <button
                                  type="button"
                                  onClick={() =>
                                    copyText(mfaSetupData.otpauth_uri, "OTPAuth URI")
                                  }
                                  className={secondaryBtnClass}
                                >
                                  <TbCopy size={15} strokeWidth={1.6} />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {Array.isArray(mfaSetupData.backup_codes) &&
                        mfaSetupData.backup_codes.length > 0 && (
                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <span className={labelClass}>Single-Use Backup Codes</span>
                              <button
                                type="button"
                                onClick={() =>
                                  copyText(
                                    mfaSetupData.backup_codes.join("\n"),
                                    "Backup codes"
                                  )
                                }
                                className="text-[11px] font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer"
                              >
                                <TbCopy size={13} strokeWidth={1.6} />
                                <span>Copy All</span>
                              </button>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              {mfaSetupData.backup_codes.map((code) => (
                                <div
                                  key={code}
                                  className="px-2.5 py-1 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-hairline)] font-mono text-[12px] text-[var(--text-primary)] text-center"
                                >
                                  {code}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                      <form onSubmit={handleVerifyMfa} className="space-y-2">
                        <label className={labelClass}>
                          Enter 6-Digit Verification Code
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            value={mfaCode}
                            onChange={(e) => setMfaCode(e.target.value)}
                            placeholder="123456"
                            className={`${inputClass} font-mono tracking-[0.12em]`}
                          />
                          <button
                            type="submit"
                            disabled={mfaBusy}
                            className={primaryBtnClass}
                          >
                            <TbCheck size={16} strokeWidth={1.6} />
                            <span>Verify &amp; Enable</span>
                          </button>
                        </div>
                      </form>
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={handleDisableMfa} className="space-y-3">
                  <p className="text-[13px] text-[var(--text-secondary)]">
                    Two-factor authentication is active on your account. To disable 2FA, confirm with a live TOTP code or one of your saved backup codes.
                  </p>
                  <div>
                    <label className={labelClass}>TOTP or Backup Code</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={mfaCode}
                        onChange={(e) => setMfaCode(e.target.value)}
                        placeholder="6-digit code or backup code"
                        className={`${inputClass} font-mono`}
                      />
                      <button
                        type="submit"
                        disabled={mfaBusy}
                        className={dangerBtnClass}
                      >
                        <TbLockOpen size={16} strokeWidth={1.6} />
                        <span>Disable 2FA</span>
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>

            {/* SSO Providers Admin */}
            <div className="xl:col-span-7 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
                <div className="flex items-center gap-2">
                  <TbLock
                    size={18}
                    strokeWidth={1.6}
                    className="text-[#1D4ED8] dark:text-[#2563EB]"
                  />
                  <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                    OIDC / SSO Identity Providers
                  </h3>
                </div>
                <span className="font-mono text-[12px] text-[var(--text-muted)]">
                  {ssoProviders.length} configured
                </span>
              </div>

              <form
                onSubmit={handleCreateSso}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-3.5 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-hairline)]"
              >
                <div>
                  <label className={labelClass}>Provider Code</label>
                  <input
                    type="text"
                    value={ssoForm.code}
                    onChange={(e) =>
                      setSsoForm((p) => ({ ...p, code: e.target.value }))
                    }
                    placeholder="OKTA-CAMPUS"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Display Name</label>
                  <input
                    type="text"
                    value={ssoForm.name}
                    onChange={(e) =>
                      setSsoForm((p) => ({ ...p, name: e.target.value }))
                    }
                    placeholder="Campus Okta OIDC"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Auto-Provision Role</label>
                  <select
                    value={ssoForm.auto_provision_role}
                    onChange={(e) =>
                      setSsoForm((p) => ({
                        ...p,
                        auto_provision_role: e.target.value,
                      }))
                    }
                    className={inputClass}
                  >
                    <option value="Student">Student</option>
                    <option value="Faculty">Faculty</option>
                    <option value="Assistant">Assistant</option>
                    <option value="Librarian">Librarian</option>
                    <option value="Public">Public</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Issuer URL</label>
                  <input
                    type="url"
                    value={ssoForm.issuer_url}
                    onChange={(e) =>
                      setSsoForm((p) => ({ ...p, issuer_url: e.target.value }))
                    }
                    placeholder="https://sso.campus.edu"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Client ID</label>
                  <input
                    type="text"
                    value={ssoForm.client_id}
                    onChange={(e) =>
                      setSsoForm((p) => ({ ...p, client_id: e.target.value }))
                    }
                    placeholder="librarium-web"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Authorization Endpoint</label>
                  <input
                    type="url"
                    value={ssoForm.authorization_endpoint}
                    onChange={(e) =>
                      setSsoForm((p) => ({
                        ...p,
                        authorization_endpoint: e.target.value,
                      }))
                    }
                    placeholder="https://sso.campus.edu/oauth2/authorize"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Token Endpoint</label>
                  <input
                    type="url"
                    value={ssoForm.token_endpoint}
                    onChange={(e) =>
                      setSsoForm((p) => ({
                        ...p,
                        token_endpoint: e.target.value,
                      }))
                    }
                    placeholder="https://sso.campus.edu/oauth2/token"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelClass}>JWKS URI</label>
                  <input
                    type="url"
                    value={ssoForm.jwks_uri}
                    onChange={(e) =>
                      setSsoForm((p) => ({ ...p, jwks_uri: e.target.value }))
                    }
                    placeholder="https://sso.campus.edu/.well-known/jwks.json"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={ssoSubmitting}
                    className={`${primaryBtnClass} w-full justify-center`}
                  >
                    <TbPlus size={16} strokeWidth={1.6} />
                    <span>Add SSO Provider</span>
                  </button>
                </div>
              </form>

              <div className="border border-[var(--border-hairline)] rounded-[6px] overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                    <tr className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                      <th className="px-3.5 py-2.5">Code</th>
                      <th className="px-3.5 py-2.5">Provider</th>
                      <th className="px-3.5 py-2.5">Role</th>
                      <th className="px-3.5 py-2.5">Status</th>
                      <th className="px-3.5 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)] text-[13px]">
                    {ssoProviders.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-6 text-center text-[var(--text-muted)]"
                        >
                          No OIDC / SSO providers configured yet.
                        </td>
                      </tr>
                    ) : (
                      ssoProviders.map((provider) => (
                        <tr
                          key={provider.id}
                          className="hover:bg-[var(--bg-elevated)]/60 transition-colors"
                        >
                          <td className="px-3.5 py-2.5 font-mono text-[12px] font-medium text-[var(--text-primary)]">
                            {provider.code}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <p className="font-medium text-[var(--text-primary)]">
                              {provider.name}
                            </p>
                            <p className="font-mono text-[11px] text-[var(--text-muted)] truncate max-w-[260px]">
                              {provider.issuer_url}
                            </p>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <StatusTag variant="neutral">
                              {provider.auto_provision_role || "Student"}
                            </StatusTag>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <StatusTag
                              variant={provider.is_active ? "success" : "neutral"}
                            >
                              {provider.is_active ? "Active" : "Inactive"}
                            </StatusTag>
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => handleToggleSso(provider)}
                              className="h-7 px-2.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-primary)] cursor-pointer"
                            >
                              {provider.is_active ? "Disable" : "Enable"}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: WEBHOOKS */}
      {tab === "webhooks" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Create Webhook Form */}
            <form
              onSubmit={handleCreateWebhook}
              className="xl:col-span-4 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-4"
            >
              <div className="flex items-center gap-2 pb-3 border-b border-[var(--border-hairline)]">
                <TbWebhook
                  size={18}
                  strokeWidth={1.6}
                  className="text-[#1D4ED8] dark:text-[#2563EB]"
                />
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  Register Outbound Webhook
                </h2>
              </div>

              <div>
                <label className={labelClass}>Endpoint Name</label>
                <input
                  type="text"
                  value={webhookForm.name}
                  onChange={(e) =>
                    setWebhookForm((p) => ({ ...p, name: e.target.value }))
                  }
                  placeholder="SIEM Audit Forwarder"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Target HTTPS URL</label>
                <input
                  type="url"
                  value={webhookForm.target_url}
                  onChange={(e) =>
                    setWebhookForm((p) => ({ ...p, target_url: e.target.value }))
                  }
                  placeholder="https://hooks.campus.edu/librarium"
                  className={`${inputClass} font-mono`}
                />
              </div>

              <div>
                <label className={labelClass}>HMAC Signing Secret</label>
                <input
                  type="password"
                  value={webhookForm.secret_key}
                  onChange={(e) =>
                    setWebhookForm((p) => ({ ...p, secret_key: e.target.value }))
                  }
                  placeholder="Auto-generated if left blank"
                  className={`${inputClass} font-mono`}
                />
              </div>

              <div>
                <label className={labelClass}>Subscribed Events</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-1.5">
                  {WEBHOOK_EVENT_OPTIONS.map((ev) => {
                    const checked = webhookForm.events.includes(ev);
                    return (
                      <label
                        key={ev}
                        className={`flex items-center justify-between px-3 py-1.5 rounded-[4px] border text-[12px] font-mono cursor-pointer transition-colors ${
                          checked
                            ? "border-[#2563EB] bg-[#EFF6FF] dark:bg-[#172554]/40 text-[#1D4ED8] dark:text-[#93C5FD]"
                            : "border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                        }`}
                      >
                        <span>{ev}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleWebhookEvent(ev)}
                          className="accent-[#2563EB]"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={creatingWebhook}
                className={`${primaryBtnClass} w-full justify-center`}
              >
                <TbPlus size={16} strokeWidth={1.6} />
                <span>Create Signed Webhook</span>
              </button>
            </form>

            {/* Registered Webhooks + Delivery Ledger */}
            <div className="xl:col-span-8 space-y-6">
              <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between">
                  <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                    Configured Webhooks
                  </h2>
                  <button
                    type="button"
                    onClick={reloadWebhooks}
                    className={secondaryBtnClass}
                  >
                    <TbRefresh size={15} strokeWidth={1.6} />
                    <span>Refresh</span>
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                      <tr className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                        <th className="px-4 py-2.5">Webhook</th>
                        <th className="px-4 py-2.5">Events</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-hairline)] text-[13px]">
                      {webhooks.length === 0 ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="px-4 py-6 text-center text-[var(--text-muted)]"
                          >
                            No outbound webhooks registered.
                          </td>
                        </tr>
                      ) : (
                        webhooks.map((wh) => {
                          let evList = [];
                          if (Array.isArray(wh.events)) evList = wh.events;
                          else if (Array.isArray(wh.events_json)) evList = wh.events_json;
                          else if (typeof wh.events_json === "string") {
                            try {
                              evList = JSON.parse(wh.events_json);
                            } catch {
                              evList = [];
                            }
                          }
                          const isBusy = webhookBusyId === wh.id;
                          return (
                            <tr
                              key={wh.id}
                              className="hover:bg-[var(--bg-elevated)]/60 transition-colors"
                            >
                              <td className="px-4 py-3">
                                <p className="font-medium text-[var(--text-primary)]">
                                  {wh.name}
                                </p>
                                <p className="font-mono text-[11px] text-[var(--text-muted)] break-all">
                                  {wh.target_url}
                                </p>
                                {(wh.secret_key_masked || wh.secret_masked || wh.secret_key) && (
                                  <p className="font-mono text-[11px] text-[var(--text-secondary)] mt-0.5">
                                    Secret:{" "}
                                    {wh.secret_key_masked ||
                                      wh.secret_masked ||
                                      wh.secret_key}
                                  </p>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap gap-1">
                                  {evList.map((ev) => (
                                    <span
                                      key={ev}
                                      className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]"
                                    >
                                      {ev}
                                    </span>
                                  ))}
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <StatusTag
                                  variant={wh.is_active ? "success" : "neutral"}
                                >
                                  {wh.is_active ? "Active" : "Paused"}
                                </StatusTag>
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleTestWebhook(wh)}
                                    title="Send signed test ping"
                                    className="h-7 px-2.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    <TbSend size={13} strokeWidth={1.6} />
                                    <span>Test Ping</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleToggleWebhook(wh)}
                                    className="h-7 px-2.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
                                  >
                                    {wh.is_active ? "Pause" : "Activate"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleDeleteWebhook(wh)}
                                    aria-label={`Delete ${wh.name}`}
                                    className="h-7 w-7 rounded-[4px] border border-transparent hover:border-[#FECACA] dark:hover:border-[#7F1D1D] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 text-[var(--text-muted)] hover:text-[#B91C1C] dark:hover:text-[#F87171] inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                                  >
                                    <TbTrash size={15} strokeWidth={1.6} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Delivery Ledger */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between">
                  <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                    Recent Delivery Ledger
                  </h2>
                  <span className="font-mono text-[12px] text-[var(--text-muted)]">
                    X-Librarium-Signature (HMAC-SHA256)
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                      <tr className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                        <th className="px-4 py-2.5">Timestamp</th>
                        <th className="px-4 py-2.5">Webhook / Event</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">HTTP</th>
                        <th className="px-4 py-2.5">Response</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-hairline)] text-[13px]">
                      {deliveries.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-4 py-6 text-center text-[var(--text-muted)]"
                          >
                            No webhook deliveries recorded yet. Trigger a Test Ping above.
                          </td>
                        </tr>
                      ) : (
                        deliveries.map((d) => (
                          <tr
                            key={d.id}
                            className="hover:bg-[var(--bg-elevated)]/60 transition-colors"
                          >
                            <td className="px-4 py-2.5 font-mono text-[12px] text-[var(--text-secondary)] whitespace-nowrap">
                              {formatDateTime(d.delivered_at || d.created_at)}
                            </td>
                            <td className="px-4 py-2.5">
                              {d.webhook_name && (
                                <p className="text-[12px] font-medium text-[var(--text-primary)]">
                                  {d.webhook_name}
                                </p>
                              )}
                              <p className="font-mono text-[12px] text-[var(--text-secondary)]">
                                {d.event_name}
                              </p>
                            </td>
                            <td className="px-4 py-2.5">
                              <StatusTag
                                variant={
                                  d.status === "DELIVERED"
                                    ? "success"
                                    : d.status === "FAILED"
                                      ? "danger"
                                      : "warning"
                                }
                              >
                                {d.status}
                              </StatusTag>
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-[12px] tabular-nums text-[var(--text-primary)]">
                              {d.http_status || "—"}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[11px] text-[var(--text-muted)] max-w-[260px] truncate">
                              {d.response_body || "—"}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MARC21 & SIP2 */}
      {tab === "standards" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* MARC21 & Dublin Core Standards */}
          <div className="xl:col-span-6 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-hairline)]">
              <div className="flex items-center gap-2">
                <TbFileCode
                  size={18}
                  strokeWidth={1.6}
                  className="text-[#1D4ED8] dark:text-[#2563EB]"
                />
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  MARC21 &amp; Dublin Core Interoperability
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={exportingType === "dc"}
                  onClick={() => handleExportStandard("dc")}
                  className={secondaryBtnClass}
                >
                  <TbDownload size={15} strokeWidth={1.6} />
                  <span>Dublin Core XML</span>
                </button>
                <button
                  type="button"
                  disabled={exportingType === "marc21"}
                  onClick={() => handleExportStandard("marc21")}
                  className={secondaryBtnClass}
                >
                  <TbDownload size={15} strokeWidth={1.6} />
                  <span>MARC21 JSON</span>
                </button>
              </div>
            </div>

            <form onSubmit={handleImportStandards} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Import Format</label>
                  <select
                    value={importFormat}
                    onChange={(e) => setImportFormat(e.target.value)}
                    className={inputClass}
                  >
                    <option value="MARC21_JSON">MARC21_JSON</option>
                    <option value="DUBLIN_CORE_XML">DUBLIN_CORE_XML</option>
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Upload File (.json / .xml)</label>
                  <label className="h-9 px-3 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-2 w-full cursor-pointer">
                    <TbUpload size={15} strokeWidth={1.6} />
                    <span>Select Standards File</span>
                    <input
                      type="file"
                      accept=".json,.xml,.txt"
                      onChange={handleStandardFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                    Payload (JSON Array or OAI-DC XML)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setImportPayload(
                        importFormat === "MARC21_JSON"
                          ? SAMPLE_MARC21_PAYLOAD
                          : SAMPLE_DUBLIN_CORE_PAYLOAD
                      )
                    }
                    className="text-[11px] font-medium text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Load Sample {importFormat === "MARC21_JSON" ? "MARC21" : "Dublin Core"}
                  </button>
                </div>
                <textarea
                  rows={10}
                  value={importPayload}
                  onChange={(e) => setImportPayload(e.target.value)}
                  placeholder="Paste MARC21 JSON records or Dublin Core XML collection..."
                  className="w-full p-3 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] font-mono text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={importingStandards}
                className={primaryBtnClass}
              >
                <TbUpload size={16} strokeWidth={1.6} />
                <span>Import Catalog Standards</span>
              </button>
            </form>

            {importResult && (
              <div className="p-3.5 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-hairline)] space-y-2">
                <div className="flex items-center gap-3 text-[13px]">
                  <StatusTag variant="success">
                    Imported: {importResult.imported ?? 0}
                  </StatusTag>
                  <StatusTag variant="neutral">
                    Skipped: {importResult.skipped ?? 0}
                  </StatusTag>
                </div>
                {Array.isArray(importResult.records) &&
                  importResult.records.length > 0 && (
                    <pre className="font-mono text-[11px] text-[var(--text-secondary)] overflow-x-auto max-h-40">
                      {JSON.stringify(importResult.records, null, 2)}
                    </pre>
                  )}
              </div>
            )}
          </div>

          {/* Interactive SIP2 Kiosk Message Console */}
          <div className="xl:col-span-6 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
              <div className="flex items-center gap-2">
                <TbTerminal2
                  size={18}
                  strokeWidth={1.6}
                  className="text-[#1D4ED8] dark:text-[#2563EB]"
                />
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  3M SIP2 Self-Check Kiosk Console
                </h2>
              </div>
              <StatusTag variant="info">Pipe-Delimited + AZ Checksum</StatusTag>
            </div>

            <div>
              <span className={labelClass}>Quick Sample Presets</span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { code: "63", label: "63 Patron Info" },
                  { code: "17", label: "17 Item Info" },
                  { code: "93", label: "93 Login" },
                  { code: "11", label: "11 Checkout" },
                  { code: "09", label: "09 Checkin" },
                ].map((preset) => (
                  <button
                    key={preset.code}
                    type="button"
                    onClick={() => applySip2Preset(preset.code)}
                    className="h-7 px-2.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] font-mono text-[11px] text-[var(--text-primary)] cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleSendSip2} className="space-y-3">
              <div>
                <label className={labelClass}>SIP2 Request Frame</label>
                <textarea
                  rows={3}
                  value={sip2Message}
                  onChange={(e) => setSip2Message(e.target.value)}
                  className="w-full p-3 rounded-[4px] bg-[#0B0F14] border border-[var(--border-strong)] font-mono text-[12px] text-[#F1F5F9] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={sendingSip2}
                className={primaryBtnClass}
              >
                <TbSend size={15} strokeWidth={1.6} />
                <span>Transmit SIP2 Frame</span>
              </button>
            </form>

            <div className="space-y-2">
              <span className={labelClass}>Kiosk Session Transcript</span>
              <div className="rounded-[4px] bg-[#0B0F14] border border-[var(--border-hairline)] p-3 max-h-[340px] overflow-y-auto space-y-3 font-mono text-[12px]">
                {sip2Logs.length === 0 ? (
                  <p className="text-[#64748B]">
                    Awaiting SIP2 message transmission. Select a preset and click Transmit SIP2 Frame.
                  </p>
                ) : (
                  sip2Logs.map((entry) => (
                    <div
                      key={entry.id}
                      className="pb-3 border-b border-[#232D3B] last:border-b-0 last:pb-0 space-y-1"
                    >
                      <div className="text-[#94A3B8]">
                        [{entry.timestamp}] TX &gt;{" "}
                        <span className="text-[#F1F5F9] break-all">
                          {entry.request}
                        </span>
                      </div>
                      <div className="text-[#34D399] break-all">
                        RX &lt;{" "}
                        {typeof entry.response === "string"
                          ? entry.response
                          : entry.response?.raw_response ||
                            entry.response?.response ||
                            JSON.stringify(entry.response)}
                      </div>
                      {typeof entry.response === "object" &&
                        entry.response !== null && (
                          <pre className="text-[11px] text-[#94A3B8] overflow-x-auto pt-1">
                            {JSON.stringify(entry.response, null, 2)}
                          </pre>
                        )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: DPDP COMPLIANCE */}
      {tab === "compliance" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Patron Export & Anonymize Controls */}
            <div className="xl:col-span-5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-[var(--border-hairline)]">
                <TbUserCheck
                  size={18}
                  strokeWidth={1.6}
                  className="text-[#1D4ED8] dark:text-[#2563EB]"
                />
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  DPDP / GDPR Patron Rights Desk
                </h2>
              </div>

              <div>
                <label className={labelClass}>Select Patron Record</label>
                <select
                  value={selectedMemberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  className={inputClass}
                >
                  {members.length === 0 ? (
                    <option value="">No patrons loaded</option>
                  ) : (
                    members.map((m) => (
                      <option key={m.id} value={m.id}>
                        #{m.id} — {m.full_name} ({m.email || m.member_code || "No email"})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className={labelClass}>
                  Compliance / Erasure Audit Notes
                </label>
                <input
                  type="text"
                  value={anonymizeNotes}
                  onChange={(e) => setAnonymizeNotes(e.target.value)}
                  placeholder="Ticket #DPDP-2041 verified identity request"
                  className={inputClass}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={complianceBusy || !selectedMemberId}
                  onClick={handleExportPatronData}
                  className={primaryBtnClass}
                >
                  <TbDownload size={16} strokeWidth={1.6} />
                  <span>Export Portable Data JSON</span>
                </button>

                <button
                  type="button"
                  disabled={complianceBusy || !selectedMemberId}
                  onClick={handleAnonymizePatron}
                  className={dangerBtnClass}
                >
                  <TbTrash size={16} strokeWidth={1.6} />
                  <span>Anonymize PII</span>
                </button>
              </div>

              {exportedBundle && (
                <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className={labelClass}>Last Exported JSON Bundle</span>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          JSON.stringify(exportedBundle, null, 2),
                          "Portable JSON bundle"
                        )
                      }
                      className="text-[11px] font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <TbCopy size={13} strokeWidth={1.6} />
                      <span>Copy JSON</span>
                    </button>
                  </div>
                  <pre className="p-3 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-hairline)] font-mono text-[11px] text-[var(--text-secondary)] max-h-60 overflow-auto">
                    {JSON.stringify(exportedBundle, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            {/* Compliance Requests Ledger */}
            <div className="xl:col-span-7 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  Compliance Requests Ledger
                </h2>
                <button
                  type="button"
                  onClick={reloadCompliance}
                  className={secondaryBtnClass}
                >
                  <TbRefresh size={15} strokeWidth={1.6} />
                  <span>Refresh</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                    <tr className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                      <th className="px-4 py-2.5">ID</th>
                      <th className="px-4 py-2.5">Member</th>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Notes</th>
                      <th className="px-4 py-2.5">Completed At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)] text-[13px]">
                    {complianceRequests.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-6 text-center text-[var(--text-muted)]"
                        >
                          No compliance export or erasure requests recorded yet.
                        </td>
                      </tr>
                    ) : (
                      complianceRequests.map((req) => (
                        <tr
                          key={req.id}
                          className="hover:bg-[var(--bg-elevated)]/60 transition-colors"
                        >
                          <td className="px-4 py-2.5 font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
                            #{req.id}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[12px] text-[var(--text-primary)]">
                            {req.member_name
                              ? `${req.member_name} (#${req.member_id})`
                              : `Member #${req.member_id}`}
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusTag
                              variant={
                                req.request_type === "ANONYMIZE"
                                  ? "warning"
                                  : "info"
                              }
                            >
                              {req.request_type}
                            </StatusTag>
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusTag
                              variant={
                                req.status === "COMPLETED" ? "success" : "danger"
                              }
                            >
                              {req.status}
                            </StatusTag>
                          </td>
                          <td className="px-4 py-2.5 text-[12px] text-[var(--text-secondary)] max-w-[220px] truncate">
                            {req.notes || "—"}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[12px] text-[var(--text-muted)] whitespace-nowrap">
                            {formatDateTime(req.completed_at || req.created_at)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: SMART SEARCH & AI */}
      {tab === "ai" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Typo-Tolerant Smart Search */}
            <div className="xl:col-span-6 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
                <div className="flex items-center gap-2">
                  <TbSearch
                    size={18}
                    strokeWidth={1.6}
                    className="text-[#1D4ED8] dark:text-[#2563EB]"
                  />
                  <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                    Typo-Tolerant Smart Catalog Search
                  </h2>
                </div>
                {smartMeta?.latency_ms !== undefined && (
                  <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                    {smartMeta.latency_ms} ms
                  </span>
                )}
              </div>

              <form onSubmit={handleSmartSearch} className="flex items-center gap-2">
                <input
                  type="text"
                  value={smartQuery}
                  onChange={(e) => setSmartQuery(e.target.value)}
                  placeholder="Try misspelled title or author (e.g., 'Algortihms' or 'Knutth')..."
                  className={inputClass}
                />
                <button
                  type="submit"
                  disabled={searchingSmart}
                  className={primaryBtnClass}
                >
                  <TbSparkles size={15} strokeWidth={1.6} />
                  <span>Search</span>
                </button>
              </form>

              <div className="border border-[var(--border-hairline)] rounded-[6px] overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                    <tr className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                      <th className="px-3.5 py-2.5">Title &amp; Author</th>
                      <th className="px-3.5 py-2.5">ISBN</th>
                      <th className="px-3.5 py-2.5 text-right">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)] text-[13px]">
                    {smartResults.length === 0 ? (
                      <tr>
                        <td
                          colSpan={3}
                          className="px-4 py-6 text-center text-[var(--text-muted)]"
                        >
                          Run a fuzzy search query to inspect Damerau-Levenshtein matches.
                        </td>
                      </tr>
                    ) : (
                      smartResults.map((item) => (
                        <tr
                          key={item.id}
                          className="hover:bg-[var(--bg-elevated)]/60 transition-colors"
                        >
                          <td className="px-3.5 py-2.5">
                            <p className="font-medium text-[var(--text-primary)]">
                              {item.title}
                            </p>
                            <p className="text-[12px] text-[var(--text-secondary)]">
                              {item.author} · {item.category || "General"}
                            </p>
                            {Array.isArray(item.matched_terms) &&
                              item.matched_terms.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {item.matched_terms.map((term, idx) => {
                                    const termLabel =
                                      typeof term === "string"
                                        ? term
                                        : `${term.field || "match"}:${term.matched_token || term.query_token || ""}${
                                            Number(term.distance) > 0
                                              ? ` (d=${term.distance})`
                                              : ""
                                          }`;
                                    const termKey =
                                      typeof term === "string"
                                        ? `${term}-${idx}`
                                        : `${term.field || "f"}-${term.query_token || ""}-${term.matched_token || ""}-${idx}`;
                                    return (
                                      <span
                                        key={termKey}
                                        className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]"
                                      >
                                        {termLabel}
                                      </span>
                                    );
                                  })}
                                </div>
                              )}
                          </td>
                          <td className="px-3.5 py-2.5 font-mono text-[12px] text-[var(--text-secondary)]">
                            {item.isbn || "—"}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono text-[12px] font-semibold tabular-nums text-[#1D4ED8] dark:text-[#60A5FA]">
                            {Number(item.score ?? 0).toFixed(2)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* OCR Text ISBN Extractor */}
            <div className="xl:col-span-6 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
                <div className="flex items-center gap-2">
                  <TbScan
                    size={18}
                    strokeWidth={1.6}
                    className="text-[#1D4ED8] dark:text-[#2563EB]"
                  />
                  <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                    OCR Text ISBN Extractor
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setOcrText(SAMPLE_OCR_TEXT)}
                  className="text-[11px] font-medium text-[#2563EB] hover:underline cursor-pointer"
                >
                  Load Sample OCR
                </button>
              </div>

              <form onSubmit={handleParseOcr} className="space-y-3">
                <div>
                  <label className={labelClass}>
                    Raw OCR Scan Text (Title Page / Spine)
                  </label>
                  <textarea
                    rows={5}
                    value={ocrText}
                    onChange={(e) => setOcrText(e.target.value)}
                    placeholder="Paste raw OCR output containing ISBN-10 or ISBN-13 strings..."
                    className="w-full p-3 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] font-mono text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={parsingOcr}
                  className={primaryBtnClass}
                >
                  <TbQrcode size={16} strokeWidth={1.6} />
                  <span>Extract &amp; Validate ISBNs</span>
                </button>
              </form>

              {ocrResult && (
                <div className="p-3.5 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-hairline)] space-y-3">
                  <div>
                    <span className={labelClass}>
                      Check-Digit Verified ISBNs ({ocrResult.valid_isbns?.length ?? 0})
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(ocrResult.valid_isbns || []).length === 0 ? (
                        <span className="text-[12px] text-[var(--text-muted)]">
                          No valid ISBN-10/13 check digits detected.
                        </span>
                      ) : (
                        ocrResult.valid_isbns.map((isbn, idx) => {
                          const isbnLabel =
                            typeof isbn === "string"
                              ? isbn
                              : isbn.isbn13 || isbn.normalized || isbn.raw || "";
                          const isbnFormat =
                            typeof isbn === "object" && isbn?.format
                              ? ` (${isbn.format})`
                              : "";
                          const isbnKey =
                            typeof isbn === "string"
                              ? `${isbn}-${idx}`
                              : `${isbn.normalized || isbn.raw || "isbn"}-${idx}`;
                          return (
                            <span
                              key={isbnKey}
                              className="rounded-[2px] border border-[#BBF7D0] dark:border-[#065F46] bg-[#F0FDF4] dark:bg-[#064E3B]/30 px-2 py-0.5 font-mono text-[12px] text-[#15803D] dark:text-[#34D399]"
                            >
                              {isbnLabel}
                              {isbnFormat}
                            </span>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div>
                    <span className={labelClass}>
                      Existing Catalog Matches ({ocrResult.existing_matches?.length ?? 0})
                    </span>
                    {(ocrResult.existing_matches || []).length === 0 ? (
                      <p className="text-[12px] text-[var(--text-muted)]">
                        None of the extracted ISBNs are currently in the catalog.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {ocrResult.existing_matches.map((match) => (
                          <div
                            key={match.id}
                            className="flex items-center justify-between px-3 py-1.5 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[12px]"
                          >
                            <span className="font-medium text-[var(--text-primary)]">
                              {match.title}
                            </span>
                            <span className="font-mono text-[var(--text-secondary)]">
                              {match.isbn}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Demand Forecasting Priority Table */}
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <TbTrendingUp
                  size={18}
                  strokeWidth={1.6}
                  className="text-[#1D4ED8] dark:text-[#2563EB]"
                />
                <div>
                  <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                    Acquisition Demand Forecasting Priority
                  </h2>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Ranked by 90-day circulation velocity, pending hold queue pressure, and patron acquisition votes
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={loadingForecast}
                onClick={reloadForecast}
                className={secondaryBtnClass}
              >
                <TbRefresh size={15} strokeWidth={1.6} />
                <span>Recompute Forecast</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                  <tr className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                    <th className="px-4 py-2.5">Book Title &amp; Author</th>
                    <th className="px-4 py-2.5">ISBN</th>
                    <th className="px-4 py-2.5 text-right">Stock (Avail/Total)</th>
                    <th className="px-4 py-2.5 text-right">90d Borrows</th>
                    <th className="px-4 py-2.5 text-right">Hold Pressure</th>
                    <th className="px-4 py-2.5 text-right">Demand Index</th>
                    <th className="px-4 py-2.5 text-right">Recommended Copies</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)] text-[13px]">
                  {forecastRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-6 text-center text-[var(--text-muted)]"
                      >
                        No demand forecasting records available yet.
                      </td>
                    </tr>
                  ) : (
                    forecastRows.map((row) => {
                      const recCopies = Number(row.recommended_additional_copies ?? 0);
                      const holdPressure =
                        row.hold_pressure ?? row.pending_holds ?? row.active_holds ?? 0;
                      const borrows90d =
                        row.borrows_90d ?? row.borrow_count_90d ?? row.borrows_last_90d ?? 0;
                      const avail = row.available ?? row.available_copies ?? 0;
                      const total = row.quantity ?? row.total_copies ?? 0;
                      const demandScore = row.demand_index ?? row.demand_score ?? 0;

                      return (
                        <tr
                          key={row.book_id || row.id || row.title}
                          className="hover:bg-[var(--bg-elevated)]/60 transition-colors"
                        >
                          <td className="px-4 py-3">
                            <p className="font-medium text-[var(--text-primary)]">
                              {row.title}
                            </p>
                            <p className="text-[12px] text-[var(--text-secondary)]">
                              {row.author || "—"}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-mono text-[12px] text-[var(--text-secondary)]">
                            {row.isbn || "—"}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-[12px] tabular-nums text-[var(--text-primary)]">
                            {avail} / {total}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-[12px] tabular-nums text-[var(--text-primary)]">
                            {borrows90d}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-[12px] tabular-nums text-[var(--text-primary)]">
                            {holdPressure}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
                            {Number(demandScore).toFixed(1)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <StatusTag
                              variant={
                                recCopies > 0
                                  ? recCopies >= 3
                                    ? "danger"
                                    : "warning"
                                  : "neutral"
                              }
                            >
                              +{recCopies} copies
                            </StatusTag>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </MainLayout>
  );
}

export default Ecosystem;
