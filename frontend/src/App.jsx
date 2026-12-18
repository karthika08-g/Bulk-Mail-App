import { useEffect, useMemo, useState } from "react";
import "./App.css";

const API_URL = "https://bulk-mail-app-4-a43d.onrender.com/api/mail";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function App() {
  const [activePage, setActivePage] = useState("Overview");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [recipients, setRecipients] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [selectedCampaign, setSelectedCampaign] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [sending, setSending] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [settings, setSettings] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("bulkmail-settings")) || {
        workspaceName: "BulkMail",
        adminName: "Admin User",
        emailNotifications: true,
        compactTable: false,
      };
    } catch {
      return {
        workspaceName: "BulkMail",
        adminName: "Admin User",
        emailNotifications: true,
        compactTable: false,
      };
    }
  });

  const menuItems = [
    { name: "Overview", icon: "⌂" },
    { name: "Compose Mail", icon: "✉" },
    { name: "Email History", icon: "◷" },
    { name: "Analytics", icon: "▥" },
    { name: "Settings", icon: "⚙" },
  ];

  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const response = await fetch(`${API_URL}/history`);
      if (!response.ok) throw new Error("Unable to load email history");

      const data = await response.json();
      const history = (Array.isArray(data) ? data : []).map((email) => ({
        id: email._id,
        subject: email.subject || "(No subject)",
        recipients: Array.isArray(email.recipients) ? email.recipients.length : 0,
        recipientEmails: Array.isArray(email.recipients) ? email.recipients : [],
        message: email.message || "",
        status: email.status || "Pending",
        date: email.sentAt
          ? new Date(email.sentAt).toLocaleString("en-IN", {
              dateStyle: "medium",
              timeStyle: "short",
            })
          : "Date unavailable",
        sentAt: email.sentAt || null,
      }));

      setCampaigns(history);
    } catch (error) {
      console.error("History loading error:", error);
      alert(`Could not load campaign history. ${error.message}`);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  useEffect(() => {
    localStorage.setItem("bulkmail-settings", JSON.stringify(settings));
  }, [settings]);

  const parseRecipients = (value) =>
    [...new Set(value.split(/[,;\s]+/).map((email) => email.trim().toLowerCase()).filter(Boolean))];

  const emailList = useMemo(() => parseRecipients(recipients), [recipients]);
  const invalidEmails = emailList.filter((email) => !emailPattern.test(email));

  const sendMail = async (event) => {
    event.preventDefault();

    if (!subject.trim() || !body.trim() || emailList.length === 0) {
      alert("Please enter a subject, recipients and message.");
      return;
    }

    if (invalidEmails.length > 0) {
      alert(`Please correct these invalid email addresses:\n${invalidEmails.join("\n")}`);
      return;
    }

    setSending(true);
    try {
      const response = await fetch(`${API_URL}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: subject.trim(),
          recipients: emailList,
          message: body.trim(),
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Failed to send campaign");

      alert(data.message || "Campaign request completed successfully.");
      setSubject("");
      setBody("");
      setRecipients("");
      setCurrentPage(1);
      await loadHistory();
      setActivePage("Email History");
    } catch (error) {
      console.error("Send campaign error:", error);
      alert(`Email sending failed: ${error.message}`);
    } finally {
      setSending(false);
    }
  };

  const filteredCampaigns = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return campaigns.filter((campaign) => {
      const matchesSearch =
        !query ||
        campaign.subject.toLowerCase().includes(query) ||
        campaign.recipientEmails.some((email) => email.toLowerCase().includes(query));
      const matchesStatus =
        statusFilter === "All" || campaign.status.toLowerCase() === statusFilter.toLowerCase();
      return matchesSearch && matchesStatus;
    });
  }, [campaigns, searchTerm, statusFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredCampaigns.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedCampaigns = filteredCampaigns.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const totalRecipients = campaigns.reduce((sum, campaign) => sum + campaign.recipients, 0);
  const sentCampaigns = campaigns.filter((campaign) => campaign.status.toLowerCase() === "sent");
  const failedCampaigns = campaigns.filter((campaign) => campaign.status.toLowerCase() === "failed");
  const pendingCampaigns = campaigns.filter((campaign) => campaign.status.toLowerCase() === "pending");
  const sentRecipients = sentCampaigns.reduce((sum, campaign) => sum + campaign.recipients, 0);
  const deliveryRate = campaigns.length
    ? Math.round((sentCampaigns.length / campaigns.length) * 100)
    : 0;

  const openCampaign = (campaign) => setSelectedCampaign(campaign);
  const closeCampaign = () => setSelectedCampaign(null);

  const deleteCampaign = async () => {
    if (!selectedCampaign?.id) {
      alert("This campaign does not have a database ID, so it cannot be deleted.");
      return;
    }

    if (!window.confirm("Are you sure you want to delete this campaign?")) return;

    try {
      const response = await fetch(`${API_URL}/${selectedCampaign.id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Delete failed");

      setSelectedCampaign(null);
      await loadHistory();
      alert("Campaign deleted successfully.");
    } catch (error) {
      alert(`Delete failed: ${error.message}`);
    }
  };

  const exportHistory = () => {
    if (campaigns.length === 0) {
      alert("There is no campaign history to export.");
      return;
    }

    const headers = ["Subject", "Recipients Count", "Recipient Emails", "Date", "Status", "Message"];
    const rows = campaigns.map((campaign) => [
      campaign.subject,
      campaign.recipients,
      campaign.recipientEmails.join("; "),
      campaign.date,
      campaign.status,
      campaign.message,
    ]);

    const csv = [headers, ...rows]
      .map((row) =>
        row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")
      )
      .join("\r\n");

    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `bulkmail-history-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const updateSetting = (key, value) => {
    setSettings((previous) => ({ ...previous, [key]: value }));
  };

  const statusCount = (status) =>
    campaigns.filter((campaign) => campaign.status.toLowerCase() === status.toLowerCase()).length;

  return (
    <div className="app">
      <style>{`
        .bm-toolbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:14px}
        .bm-toolbar input,.bm-toolbar select,.bm-setting-input{padding:11px 13px;border:1px solid rgba(139,220,177,.25);border-radius:10px;background:#10251f;color:inherit;max-width:100%}
        .bm-toolbar input{width:min(300px,100%)}
        .bm-pagination{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:16px 4px}
        .bm-pagination button{border:1px solid rgba(139,220,177,.25);border-radius:9px;padding:8px 13px;background:#10251f;color:#f4fff9;cursor:pointer}
        .bm-pagination button:disabled{opacity:.4;cursor:not-allowed}
        .bm-chart-row{margin:18px 0}
        .bm-chart-label{display:flex;justify-content:space-between;gap:12px;margin-bottom:8px;font-size:13px}
        .bm-chart-track{height:10px;border-radius:20px;background:rgba(139,220,177,.12);overflow:hidden}
        .bm-chart-fill{height:100%;border-radius:20px;background:#8bdcb1}
        .bm-settings-row{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:18px 0;border-bottom:1px solid rgba(139,220,177,.13)}
        .bm-settings-row:last-child{border-bottom:0}
        .bm-settings-row p{margin:5px 0 0;opacity:.7;font-size:13px}
        .bm-toggle{width:44px;height:24px;accent-color:#8bdcb1;cursor:pointer}
        .bm-empty{text-align:center;padding:28px!important;opacity:.7}
        .bm-error-list{color:#d76b6b;font-size:12px;margin-top:8px;overflow-wrap:anywhere}
        @media(max-width:760px){
          .app{display:block!important}
          .sidebar{width:100%!important;min-height:auto!important;position:relative!important}
          .sidebar nav{display:flex;overflow-x:auto;gap:6px}
          .nav-item{white-space:nowrap;flex:0 0 auto}
          .sidebar-bottom{display:none!important}
          .main{width:100%!important;min-width:0!important}
          .topbar{padding:18px!important;gap:12px;flex-wrap:wrap}
          .content{padding:16px!important}
          .stats-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}
          .welcome-banner{padding:22px!important}
          .banner-art{display:none!important}
          .section-heading{gap:12px;flex-wrap:wrap}
          .bm-settings-row{align-items:flex-start}
        }
        @media(max-width:420px){
          .stats-grid{grid-template-columns:1fr!important}
          .bm-toolbar input{width:100%}
          .bm-toolbar>*{max-width:100%}
        }
      `}</style>

      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">B</div>
          <h2>{settings.workspaceName}<span>.</span></h2>
        </div>

        <p className="menu-label">WORKSPACE</p>
        <nav>
          {menuItems.map((item) => (
            <button
              key={item.name}
              className={`nav-item ${activePage === item.name ? "active" : ""}`}
              onClick={() => setActivePage(item.name)}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.name}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="upgrade-card">
            <span>✦</span>
            <h3>Grow your reach</h3>
            <p>Manage your email campaigns in one place.</p>
          </div>
          <div className="profile">
            <div className="avatar">{settings.adminName.charAt(0).toUpperCase() || "A"}</div>
            <div>
              <h4>{settings.adminName}</h4>
              <p>Administrator</p>
            </div>
            <span>⋯</span>
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <p className="breadcrumb">Workspace / {activePage}</p>
            <h1>{activePage}</h1>
          </div>
          <div className="top-actions">
            <span className="date-label">✧ {new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" })}</span>
            <div className="top-avatar">{settings.adminName.charAt(0).toUpperCase() || "A"}</div>
          </div>
        </header>

        {activePage === "Overview" && (
          <section className="content">
            <div className="welcome-banner">
              <div>
                <span className="welcome-tag">YOUR EMAIL WORKSPACE</span>
                <h2>Make every email count.</h2>
                <p>Create campaigns, reach your audience and track your email activity from one place.</p>
                <button className="banner-button" onClick={() => setActivePage("Compose Mail")}>
                  + Create Campaign
                </button>
              </div>
              <div className="banner-art">✉</div>
            </div>

            <div className="section-heading">
              <div>
                <h2>Performance Overview</h2>
                <p>Live summary from your saved campaign history.</p>
              </div>
              <span className="period">All Time</span>
            </div>

            <div className="stats-grid">
              <StatCard label="Total Campaigns" value={campaigns.length} note="Saved campaigns" icon="✉" tone="purple" />
              <StatCard label="Emails Sent" value={sentRecipients} note="Recipients in sent campaigns" icon="↗" tone="green" />
              <StatCard label="Total Recipients" value={totalRecipients} note="Across all campaigns" icon="♧" tone="blue" />
              <StatCard label="Failed Campaigns" value={failedCampaigns.length} note="Campaigns marked failed" icon="!" tone="red" />
            </div>

            <div className="section-heading history-heading">
              <div>
                <h2>Recent Campaigns</h2>
                <p>Latest email campaign activity.</p>
              </div>
              <button className="text-button" onClick={() => setActivePage("Email History")}>View All →</button>
            </div>
            <CampaignTable campaigns={campaigns.slice(0, 5)} onSelect={openCampaign} />
          </section>
        )}

        {activePage === "Compose Mail" && (
          <section className="content">
            <div className="section-heading">
              <div>
                <h2>Create a new campaign</h2>
                <p>Prepare and send emails to your audience.</p>
              </div>
            </div>

            <div className="compose-card">
              <div className="compose-heading">
                <div className="compose-symbol">✉</div>
                <div>
                  <h2>Compose Email</h2>
                  <p>Craft your message and connect with your audience.</p>
                </div>
              </div>

              <form onSubmit={sendMail}>
                <label>EMAIL SUBJECT</label>
                <input
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  placeholder="Enter your email subject..."
                  maxLength={180}
                  required
                />

                <label>RECIPIENT EMAILS</label>
                <textarea
                  className="recipient-box"
                  value={recipients}
                  onChange={(event) => setRecipients(event.target.value)}
                  placeholder="example@gmail.com, hello@gmail.com"
                  required
                />
                <small>
                  Separate addresses using commas, semicolons, spaces or new lines.
                  {emailList.length > 0 && ` ${emailList.length} unique recipient(s) detected.`}
                </small>
                {invalidEmails.length > 0 && (
                  <div className="bm-error-list">
                    Invalid: {invalidEmails.join(", ")}
                  </div>
                )}

                <label>EMAIL MESSAGE</label>
                <textarea
                  className="body-box"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  placeholder="Write your email message here..."
                  required
                />

                <div className="compose-footer">
                  <span>✧ Review your content before sending.</span>
                  <button type="submit" disabled={sending}>
                    {sending ? "Sending..." : "Send Campaign →"}
                  </button>
                </div>
              </form>
            </div>
          </section>
        )}

        {activePage === "Email History" && (
          <section className="content">
            <div className="section-heading">
              <div>
                <h2>Campaign History</h2>
                <p>Search, filter, review and export your saved campaigns.</p>
                <div className="bm-toolbar">
                  <input
                    type="search"
                    placeholder="Search subject or recipient..."
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                  />
                  <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                    <option value="All">All statuses</option>
                    <option value="Sent">Sent</option>
                    <option value="Pending">Pending</option>
                    <option value="Failed">Failed</option>
                  </select>
                  <button className="text-button" onClick={() => { setSearchTerm(""); setStatusFilter("All"); }}>
                    Clear Filters ✕
                  </button>
                  <button className="text-button" onClick={exportHistory}>↓ Export CSV</button>
                </div>
              </div>
              <div className="bm-toolbar">
                <button className="primary-button" onClick={() => setActivePage("Compose Mail")}>+ New Campaign</button>
                <button className="text-button" onClick={loadHistory} disabled={loadingHistory}>
                  {loadingHistory ? "Loading..." : "↻ Refresh"}
                </button>
              </div>
            </div>

            <CampaignTable campaigns={paginatedCampaigns} onSelect={openCampaign} compact={settings.compactTable} />

            <div className="bm-pagination">
              <span>
                Showing {filteredCampaigns.length === 0 ? 0 : (safePage - 1) * pageSize + 1}
                {"–"}{Math.min(safePage * pageSize, filteredCampaigns.length)} of {filteredCampaigns.length}
              </span>
              <div className="bm-toolbar" style={{ marginTop: 0 }}>
                <label htmlFor="page-size">Rows</label>
                <select id="page-size" value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}>
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                </select>
                <button onClick={() => setCurrentPage(1)} disabled={safePage === 1}>First</button>
                <button onClick={() => setCurrentPage((page) => Math.max(1, page - 1))} disabled={safePage === 1}>← Prev</button>
                <span>Page {safePage} of {totalPages}</span>
                <button onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))} disabled={safePage === totalPages}>Next →</button>
                <button onClick={() => setCurrentPage(totalPages)} disabled={safePage === totalPages}>Last</button>
              </div>
            </div>
          </section>
        )}

        {activePage === "Analytics" && (
          <section className="content">
            <div className="section-heading">
              <div>
                <h2>Campaign Analytics</h2>
                <p>Performance calculated from campaign records returned by your backend.</p>
              </div>
            </div>

            <div className="stats-grid">
              <StatCard label="Total Campaigns" value={campaigns.length} note="All records" icon="✉" tone="purple" />
              <StatCard label="Total Recipients" value={totalRecipients} note="All recipient entries" icon="♧" tone="blue" />
              <StatCard label="Sent Campaigns" value={sentCampaigns.length} note={`${sentRecipients} recipient entries`} icon="↗" tone="green" />
              <StatCard label="Delivery Rate" value={`${deliveryRate}%`} note="Sent campaigns / all campaigns" icon="%" tone="green" />
            </div>

            <div className="analytics-card">
              <h2>Campaign Status Distribution</h2>
              <StatusBar label="Sent" count={statusCount("Sent")} total={campaigns.length} />
              <StatusBar label="Pending" count={statusCount("Pending")} total={campaigns.length} />
              <StatusBar label="Failed" count={statusCount("Failed")} total={campaigns.length} />
              <p style={{ opacity: 0.65, fontSize: 12, marginTop: 18 }}>
                Status values reflect what the backend stores. Delivery/open tracking requires provider webhook integration.
              </p>
            </div>

            <div className="stats-grid" style={{ marginTop: 20 }}>
              <StatCard label="Pending Campaigns" value={pendingCampaigns.length} note="Awaiting status update" icon="◷" tone="blue" />
              <StatCard label="Failed Campaigns" value={failedCampaigns.length} note="Needs review" icon="!" tone="red" />
            </div>
          </section>
        )}

        {activePage === "Settings" && (
          <section className="content">
            <div className="settings-card">
              <h2>Workspace Settings</h2>
              <p>Update your local workspace preferences.</p>

              <div className="bm-settings-row">
                <div>
                  <h3>Workspace Name</h3>
                  <p>This name appears in the sidebar.</p>
                </div>
                <input
                  className="bm-setting-input"
                  value={settings.workspaceName}
                  maxLength={24}
                  onChange={(event) => updateSetting("workspaceName", event.target.value)}
                />
              </div>

              <div className="bm-settings-row">
                <div>
                  <h3>Admin Display Name</h3>
                  <p>Name shown in the profile area.</p>
                </div>
                <input
                  className="bm-setting-input"
                  value={settings.adminName}
                  maxLength={32}
                  onChange={(event) => updateSetting("adminName", event.target.value)}
                />
              </div>

              <div className="bm-settings-row">
                <div>
                  <h3>Email Notifications</h3>
                  <p>Local preference only; does not change Resend settings.</p>
                </div>
                <input
                  className="bm-toggle"
                  type="checkbox"
                  checked={settings.emailNotifications}
                  onChange={(event) => updateSetting("emailNotifications", event.target.checked)}
                  aria-label="Email notifications preference"
                />
              </div>

              <div className="bm-settings-row">
                <div>
                  <h3>Compact Campaign Table</h3>
                  <p>Use a denser row layout in campaign history.</p>
                </div>
                <input
                  className="bm-toggle"
                  type="checkbox"
                  checked={settings.compactTable}
                  onChange={(event) => updateSetting("compactTable", event.target.checked)}
                  aria-label="Compact table preference"
                />
              </div>

              <div className="bm-settings-row">
                <div>
                  <h3>Database</h3>
                  <p>MongoDB connection through your backend API.</p>
                </div>
                <span>API configured</span>
              </div>

              <div className="bm-settings-row">
                <div>
                  <h3>Email Service</h3>
                  <p>Sending is handled by the backend Resend integration.</p>
                </div>
                <span>Backend managed</span>
              </div>
            </div>
          </section>
        )}

        <footer>
          <p>© {new Date().getFullYear()} {settings.workspaceName}. Built for smarter communication.</p>
          <span>Made with care ✦</span>
        </footer>
      </main>

      {selectedCampaign && (
        <div
          onClick={closeCampaign}
          role="presentation"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "rgba(5, 15, 12, 0.72)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="campaign-dialog-title"
            onClick={(event) => event.stopPropagation()}
            style={{
              width: "min(560px, 100%)",
              maxHeight: "85vh",
              overflowY: "auto",
              background: "#10251f",
              color: "#f4fff9",
              border: "1px solid rgba(139, 220, 177, 0.25)",
              borderRadius: 18,
              padding: 26,
              boxShadow: "0 24px 80px rgba(0,0,0,0.4)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, marginBottom: 22 }}>
              <div>
                <p style={{ color: "#8bdcb1", fontSize: 11, letterSpacing: 1.5, margin: "0 0 8px" }}>
                  CAMPAIGN DETAILS
                </p>
                <h2 id="campaign-dialog-title" style={{ margin: 0, fontSize: 22 }}>Email Information</h2>
              </div>
              <button onClick={closeCampaign} aria-label="Close campaign details" style={modalCloseStyle}>×</button>
            </div>

            <DetailRow label="Subject" value={selectedCampaign.subject} />
            <DetailRow label="Status" value={selectedCampaign.status} />
            <DetailRow label="Date" value={selectedCampaign.date} />
            <DetailRow label="Total Recipients" value={String(selectedCampaign.recipients)} />

            <div style={{ marginTop: 18 }}>
              <p style={detailLabelStyle}>RECIPIENT EMAILS</p>
              <div style={detailValueStyle}>
                {selectedCampaign.recipientEmails?.length
                  ? selectedCampaign.recipientEmails.join(", ")
                  : "Recipient email list is not available."}
              </div>
            </div>

            <div style={{ marginTop: 18 }}>
              <p style={detailLabelStyle}>MESSAGE</p>
              <div style={{ ...detailValueStyle, whiteSpace: "pre-wrap", lineHeight: 1.6 }}>
                {selectedCampaign.message || "No message content available."}
              </div>
            </div>

            <div style={{ display: "flex", gap: 10, marginTop: 24 }}>
              <button onClick={closeCampaign} style={{ ...modalActionStyle, background: "#8bdcb1", color: "#10251f" }}>
                Close
              </button>
              <button
                onClick={deleteCampaign}
                disabled={!selectedCampaign.id}
                style={{ ...modalActionStyle, background: "#dc4545", color: "#fff", opacity: selectedCampaign.id ? 1 : 0.5 }}
              >
                🗑 Delete Campaign
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, note, icon, tone }) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{label}</span>
        <div className={`stat-icon ${tone}`}>{icon}</div>
      </div>
      <h2>{value}</h2>
      <p>{note}</p>
    </div>
  );
}

function StatusBar({ label, count, total }) {
  const percentage = total ? Math.round((count / total) * 100) : 0;
  return (
    <div className="bm-chart-row">
      <div className="bm-chart-label">
        <span>{label}</span>
        <span>{count} campaigns ({percentage}%)</span>
      </div>
      <div className="bm-chart-track">
        <div className="bm-chart-fill" style={{ width: `${percentage}%` }} />
      </div>
    </div>
  );
}

const detailLabelStyle = {
  color: "#8bdcb1",
  fontSize: 11,
  letterSpacing: 1.2,
  margin: "0 0 7px",
  fontWeight: 700,
};

const detailValueStyle = {
  background: "rgba(255,255,255,0.06)",
  border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: 10,
  padding: 12,
  color: "#f4fff9",
  overflowWrap: "anywhere",
};

const modalCloseStyle = {
  border: "1px solid rgba(255,255,255,0.2)",
  background: "transparent",
  color: "#fff",
  borderRadius: 10,
  width: 38,
  height: 38,
  fontSize: 22,
  cursor: "pointer",
};

const modalActionStyle = {
  flex: 1,
  padding: 12,
  border: 0,
  borderRadius: 10,
  fontWeight: 700,
  cursor: "pointer",
};

function DetailRow({ label, value }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "150px 1fr", gap: 12, padding: "12px 0", borderBottom: "1px solid rgba(255,255,255,0.1)" }}>
      <span style={{ color: "#a9c7b8", fontSize: 13 }}>{label}</span>
      <strong style={{ fontSize: 14, overflowWrap: "anywhere" }}>{value}</strong>
    </div>
  );
}

function CampaignTable({ campaigns, onSelect, compact = false }) {
  return (
    <div className="table-card">
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>CAMPAIGN NAME</th>
              <th>RECIPIENTS</th>
              <th>DATE</th>
              <th>STATUS</th>
            </tr>
          </thead>
          <tbody>
            {campaigns.map((campaign, index) => (
              <tr
                key={campaign.id || `${campaign.subject}-${index}`}
                onClick={() => onSelect?.(campaign)}
                title="Click to view campaign details"
                style={{ cursor: "pointer", ...(compact ? { height: 42 } : {}) }}
              >
                <td className="campaign-name">{campaign.subject}</td>
                <td>{campaign.recipients}</td>
                <td>{campaign.date}</td>
                <td>
                  <span className={`status ${(campaign.status || "pending").toLowerCase()}`}>
                    {campaign.status || "Pending"}
                  </span>
                </td>
              </tr>
            ))}
            {campaigns.length === 0 && (
              <tr>
                <td colSpan="4" className="bm-empty">No campaigns match your filters.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default App;
