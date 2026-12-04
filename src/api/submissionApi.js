import api from "./api";

export const getSubmissions = async (params = {}) => {
  const res = await api.get("/Vendor/dashboard.php", {
    params,
  });

  return res.data;
};

// IDs go in the query string (as the API docs specify) and in the body too,
// for the older deployed API that reads them from the body.
export const updateSubmissionStatus = async ({ uniqueId, status }) => {
  const res = await api.put(
    "/Vendor/dashboard.php",
    { Unique_ID: uniqueId, Status: status },
    { params: { Unique_ID: uniqueId } },
  );

  return res.data;
};

export const updateImageStatus = async ({ imageId, campaignId, status }) => {
  const res = await api.put(
    "/Vendor/dashboard.php",
    { Image_ID: imageId, Campaign_ID: campaignId, Status: status },
    { params: { Image_ID: imageId, Campaign_ID: campaignId } },
  );

  return res.data;
};
