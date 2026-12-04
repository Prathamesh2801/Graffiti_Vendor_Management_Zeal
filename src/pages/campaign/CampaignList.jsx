import { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  getCampaigns,
  createCampaign,
  updateCampaign,
  deleteCampaign,
  getCampaignCodes,
} from "../../api/campaignApi";
import toast from "react-hot-toast";
import { apiError } from "../../api/api";
import { getUsers } from "../../api/userApi";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";

import CampaignToolbar from "../../components/features/campaign/CampaignToolbar";
import CampaignTable from "../../components/features/campaign/CampaignTable";
import CampaignPagination from "../../components/features/campaign/CampaignPagination";
import CampaignFormModal from "../../components/features/campaign/CampaignFormModal";
import DeleteConfirmModal from "../../components/features/campaign/DeleteConfirmModal";
import ViewCampaignModal from "../../components/features/campaign/ViewCampaignModal";
import CampaignQrModal from "../../components/features/campaign/CampaignQrModal";
import { getUserFromStorage } from "../../utils/userRoleLocalStorage";

const EMPTY_FORM = {
  name: "",
  description: "",
  startDate: "",
  endDate: "",
  state: "",
  walls: "",
  currentWalls: "", // edit only
  assignedUsers: [],
};

export default function CampaignList() {
  const navigate = useNavigate();
  const [allCampaigns, setAllCampaigns] = useState([]);
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState([]);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [viewTarget, setViewTarget] = useState(null);

  // QR Modal — holds the campaign to show QR for
  const [qrCampaign, setQrCampaign] = useState(null);

  // Toolbar state
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("asc");

  // Form
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const user = getUserFromStorage();
  const isAdmin = user?.role?.toLowerCase() === "admin";

  const fetchCampaigns = async () => {
    try {
      setLoading(true);
      const res = await getCampaigns();
      if (res.Status) {
        const formatted = res.Data.map((c, i) => ({
          id: c.ID,
          srNo: i + 1,
          name: c.Name,
          description: c.Description,
          state: c.State,
          walls: c.Number_of_Walls,
          currentWalls: c.Current_Number_of_Walls ?? null, // walls done, set by Admin (null = not set)
          codePrefix: c.Code_Prefix || "",
          startDate: c.Start_Date,
          endDate: c.End_Date,
          assignedUsers: c.Assigned_Users || [],
        }));
        setAllCampaigns(formatted);
      }
    } catch (error) {
      // 401 is handled globally (AuthContext logs out + toasts)
      if (error.response?.status !== 401) toast.error("Failed to load campaigns");
    } finally {
      setLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      const res = await getUsers();
      if (res.Status) {
        const valid = res.Data.filter((u) => u.Role === "Client");
        setUsers(
          valid.map((u) => ({
            value: u.Username,
            label: `${u.Username} (${u.Role})`,
          })),
        );
      }
    } catch {
      /* silent — only feeds the assign-users dropdown */
    }
  };

  useEffect(() => {
    fetchCampaigns();
    fetchUsers();
  }, []);

  // Derived on render (no extra state/effect pass): filter → sort → paginate.
  const filtered = useMemo(() => {
    let data = allCampaigns;

    if (search) {
      const q = search.toLowerCase();
      data = data.filter((c) => {
        const assignedStr = (c.assignedUsers || []).join(" ").toLowerCase();
        return [c.name, c.state, c.description, assignedStr]
          .join(" ")
          .toLowerCase()
          .includes(q);
      });
    }

    if (dateFrom) data = data.filter((c) => c.startDate >= dateFrom);
    if (dateTo) data = data.filter((c) => c.endDate <= dateTo);

    if (sortField) {
      data = [...data].sort((a, b) => {
        const av = a[sortField] ?? "";
        const bv = b[sortField] ?? "";
        if (av < bv) return sortOrder === "asc" ? -1 : 1;
        if (av > bv) return sortOrder === "asc" ? 1 : -1;
        return 0;
      });
    }

    return data;
  }, [allCampaigns, search, dateFrom, dateTo, sortField, sortOrder]);

  const campaigns = useMemo(() => {
    const start = (page - 1) * limit;
    return filtered
      .slice(start, start + limit)
      .map((c, i) => ({ ...c, srNo: start + i + 1 }));
  }, [filtered, page, limit]);

  const handleSort = (field) => {
    if (sortField === field)
      setSortOrder((o) => (o === "asc" ? "desc" : "asc"));
    else {
      setSortField(field);
      setSortOrder("asc");
    }
  };

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setShowCreateModal(true);
  };
  const openEdit = (c) => {
    setForm({
      name: c.name,
      description: c.description,
      startDate: c.startDate,
      endDate: c.endDate,
      state: c.state,
      walls: c.walls,
      currentWalls: c.currentWalls ?? "",
      assignedUsers: c.assignedUsers || [],
    });
    setEditTarget(c);
  };

  const handleSubmitCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { currentWalls: _unused, ...fields } = form; // not accepted on create
      const res = await createCampaign(fields);
      if (res.Status) {
        toast.success(
          res.First_Code
            ? `Campaign created — wall codes ${res.First_Code} to ${res.Last_Code}`
            : "Campaign created!",
          { duration: 5000 },
        );
        setShowCreateModal(false);
        setForm(EMPTY_FORM);
        fetchCampaigns();
      } else toast.error(res.Message || "Failed to create");
    } catch (err) {
      toast.error(apiError(err, "Failed to create campaign"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitEdit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      // Send "walls done" only when it changed, so older APIs without the field are unaffected.
      const { currentWalls, ...fields } = form;
      const wallsDoneChanged = String(currentWalls) !== String(editTarget.currentWalls ?? "");
      const res = await updateCampaign({
        id: editTarget.id,
        ...fields,
        ...(wallsDoneChanged && { currentWalls }),
      });
      if (res.Status) {
        toast.success("Campaign updated!");
        setEditTarget(null);
        fetchCampaigns();
      } else toast.error(res.Message || "Failed to update");
    } catch (err) {
      toast.error(apiError(err, "Failed to update campaign"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    try {
      const res = await deleteCampaign(deleteTarget.id);
      if (res.Status) {
        toast.success("Campaign deleted");
        setDeleteTarget(null);
        fetchCampaigns();
      } else toast.error(res.Message || "Failed to delete");
    } catch (err) {
      toast.error(apiError(err, "Failed to delete campaign"));
    }
  };

  const exportAllToExcel = () => {
    const data = allCampaigns.map((c) => ({
      Name: c.name,
      State: c.state,
      Walls: c.walls,
      "Walls Done": c.currentWalls ?? "",
      "Start Date": c.startDate,
      "End Date": c.endDate,
      "Assigned Users": (c.assignedUsers || []).join(", "),
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Campaigns");
    saveAs(
      new Blob([XLSX.write(wb, { bookType: "xlsx", type: "array" })]),
      "Campaigns.xlsx",
    );
  };

  const exportCampaignCodes = async (campaign) => {
    try {
      const res = await getCampaignCodes(campaign.id);
      if (res.Status && res.Codes) {
        const data = res.Codes.map((code, i) => ({ SrNo: i + 1, Code: code }));
        const ws = XLSX.utils.json_to_sheet(data);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Codes");
        saveAs(
          new Blob([XLSX.write(wb, { bookType: "xlsx", type: "array" })]),
          `${campaign.name}_Codes.xlsx`,
        );
        toast.success("Codes exported!");
      } else {
        toast.error("No codes found for this campaign");
      }
    } catch (err) {
      toast.error(apiError(err, "Failed to fetch campaign codes"));
    }
  };


  return (
    <div
      className="min-h-screen"
      style={{
        background: "var(--color-bg)",
        color: "var(--color-text-primary)",
      }}
    >
      <div className="max-w-full px-4 sm:px-6 py-6">
        {/* Header */}
        <div className="mb-6">
          <h2 className="font-display text-3xl font-bold uppercase tracking-wide text-secondary">
            Campaign Management
          </h2>
          <p className="text-text-secondary text-sm mt-1 font-body">
            View and manage all campaigns across Admin & Client users.
          </p>
        </div>

        <CampaignToolbar
          search={search}
          setSearch={(v) => {
            setSearch(v);
            setPage(1);
          }}
          dateFrom={dateFrom}
          setDateFrom={(v) => {
            setDateFrom(v);
            setPage(1);
          }}
          dateTo={dateTo}
          setDateTo={(v) => {
            setDateTo(v);
            setPage(1);
          }}
          limit={limit}
          setLimit={(v) => {
            setLimit(v);
            setPage(1);
          }}
          onRefresh={fetchCampaigns}
          onCreateClick={openCreate}
          onExportAll={exportAllToExcel}
          loading={loading}
        />

        <CampaignTable
          campaigns={campaigns}
          loading={loading}
          sortField={sortField}
          sortOrder={sortOrder}
          onSort={handleSort}
          onView={setViewTarget}
          onEdit={openEdit}
          onDelete={setDeleteTarget}
          onExportCodes={exportCampaignCodes}
          // ── NEW: opens QR modal for this campaign ──
          onShowQr={setQrCampaign}
          isAdmin={isAdmin}
        />

        <CampaignPagination
          page={page}
          limit={limit}
          total={filtered.length}
          onPrev={() => setPage((p) => p - 1)}
          onNext={() => setPage((p) => p + 1)}
        />
      </div>

      {/* Modals */}
      {showCreateModal && (
        <CampaignFormModal
          mode="create"
          form={form}
          setForm={setForm}
          users={users}
          submitting={submitting}
          onSubmit={handleSubmitCreate}
          onClose={() => setShowCreateModal(false)}
        />
      )}

      {editTarget && (
        <CampaignFormModal
          mode="edit"
          form={form}
          setForm={setForm}
          users={users}
          submitting={submitting}
          onSubmit={handleSubmitEdit}
          onClose={() => setEditTarget(null)}
        />
      )}

      {deleteTarget && (
        <DeleteConfirmModal
          campaign={deleteTarget}
          onConfirm={handleDelete}
          onClose={() => setDeleteTarget(null)}
        />
      )}

      {viewTarget && (
        <ViewCampaignModal
          campaign={viewTarget}
          isAdmin={isAdmin}
          onClose={() => setViewTarget(null)}
          onEdit={() => {
            setViewTarget(null);
            openEdit(viewTarget);
          }}
          onViewSubmissions={() => {
            setViewTarget(null);
            navigate(`/app/campaigns/${viewTarget.id}/submissions`, {
              state: { campaign: viewTarget },
            });
          }}
        />
      )}

      {/* ── QR Code Modal ── */}
      {qrCampaign && (
        <CampaignQrModal
          campaign={qrCampaign}
          onClose={() => setQrCampaign(null)}
        />
      )}
    </div>
  );
}
