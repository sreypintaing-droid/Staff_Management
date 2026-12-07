(function () {
  const isLocalhost = ["localhost", "127.0.0.1"].includes(
    window.location.hostname,
  );
  const localApi = `http://${window.location.hostname}:3000/api`;
  const API_BASE =
    window.MF_API_BASE ||
    (isLocalhost ? localApi : `${window.location.origin}/api`);
  const roleLabels = {
    admin: "Admin",
    loan_officer: "Loan Officer",
    finance_staff: "Finance Staff",
    branch_manager: "Branch Manager",
  };
  const frequencies = {
    weekly: "Weekly",
    bi_weekly: "Bi-weekly",
    monthly: "Monthly",
  };
  const statuses = {
    under_review: "Under Review",
    pending: "Pending",
    approved: "Approved",
    rejected: "Rejected",
    active: "Active",
    completed: "Completed",
  };
  const dateOnly = (value) => (value ? String(value).slice(0, 10) : "");
  const methodLabel = (value) =>
    ({
      cash: "Cash",
      bank_transfer: "Bank Transfer",
      other: "Other",
    })[value] || value;

  function csrfToken() {
    const match = document.cookie.match(/(?:^|;\s*)mf_csrf_token=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : "";
  }

  async function request(path, options = {}) {
    const method = String(options.method || "GET").toUpperCase();
    const headers = {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    };
    if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
      const token = csrfToken();
      if (token) headers["X-CSRF-Token"] = token;
    }
    const config = {
      ...options,
      credentials: "include",
      headers,
    };
    const response = await fetch(`${API_BASE}${path}`, config);
    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
      ? await response.json()
      : null;
    if (!response.ok || (payload && payload.success === false)) {
      const error = new Error(
        payload?.message || `Request failed (${response.status}).`,
      );
      error.status = response.status;
      error.details = payload?.errors || [];
      throw error;
    }
    return payload;
  }

  function sessionUser(user) {
    return {
      id: user.id,
      name: user.fullName,
      email: user.email,
      role: roleLabels[user.role] || user.role,
    };
  }

  async function login(identifier, password) {
    const payload = await request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier, password }),
    });
    return sessionUser(payload.data.user);
  }

  async function initialize() {
    const payload = await request("/auth/me");
    const user = sessionUser(payload.data.user);
    window.MF.setSession(user, true);
    await refreshData();
    return user;
  }

  async function refreshData() {
    const payload = await request("/bootstrap");
    const source = payload.data;
    const data = {
      customers: source.customers.map((item) => ({
        ...item,
        dob: dateOnly(item.dateOfBirth),
        registered: dateOnly(item.registrationDate),
      })),
      loans: source.loans.map((item) => ({
        ...item,
        frequency: frequencies[item.paymentFrequency] || item.frequency,
        status: statuses[item.status] || item.status,
        applicationDate: dateOnly(item.applicationDate),
        disbursedDate: dateOnly(item.disbursementDate),
        approvedDate: dateOnly(item.approvalDate),
        repaid: Math.max(
          0,
          Number(item.totalRepayment || 0) - Number(item.outstanding || 0),
        ),
      })),
      schedules: source.schedules.map((item) => ({
        ...item,
        dueDate: dateOnly(item.dueDate),
        principal: item.principalAmount,
        interest: item.interestAmount,
      })),
      payments: source.payments.map((item) => ({
        ...item,
        date: dateOnly(item.paymentDate),
        method: methodLabel(item.paymentMethod),
      })),
      disbursements: source.disbursements.map((item) => ({
        ...item,
        date: dateOnly(item.date),
        method: methodLabel(item.method),
      })),
      users: source.users.map((item) => ({ ...item })),
      branches: (source.branches || []).map((item) => ({ ...item })),
      followUps: source.followUps.map((item) => ({
        ...item,
        date: dateOnly(item.date),
      })),
      settings: { ...source.settings, serverManaged: true },
      truncated: source.truncated,
    };
    window.MF.replaceData(data);
    return data;
  }

  window.MFAPI = {
    API_BASE,
    request,
    login,
    initialize,
    refreshData,
    sessionUser,
  };
})();
