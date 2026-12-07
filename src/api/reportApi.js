import api from "./api";

// PDF reports (Admin only). A request is queued; the backend's report worker builds it:
// Pending → Working → Done (Pdf_Url filled) | Failed (Error filled, can be retried).
// Unlike the rest of the API, report.php accepts JSON on POST.

/** Everything that can be chosen, with labels: { Include: {key: label}, Wall_Status, Photo_Filter, Photos_Per_Row, Max_Walls }. */
export const getReportOptions = async () => {
  const res = await api.get("/Report/report.php", { params: { options: 1 } });
  return res.data;
};

export const requestReport = async (payload) => {
  const res = await api.post("/Report/report.php", payload);
  return res.data;
};

/** Newest first. Returns { Data: [...], Total, Limit, Offset }. */
export const listReports = async ({ campaignId, limit = 20, offset = 0 }) => {
  const res = await api.get("/Report/report.php", {
    params: { campaign_id: campaignId, limit, offset },
  });
  return res.data;
};

export const retryReport = async (reportId) => {
  const res = await api.put("/Report/report.php", { report_id: reportId, retry: true });
  return res.data;
};
