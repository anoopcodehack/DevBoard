import { useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";

export const useSuggestTags = (task, selectedSnippet, updateTask) => {
  const [suggestedTags, setSuggestedTags] = useState([]);
  const [loadingTags, setLoadingTags] = useState(false);

  const handleSuggestTags = async (e) => {
    e.stopPropagation();
    const snippetCode = task?.snippets?.[selectedSnippet]?.code;
    if (!snippetCode) return;

    setLoadingTags(true);
    try {
      const saved = localStorage.getItem("devboard_user");
      const parsed = saved ? JSON.parse(saved) : null;
      const token = parsed?.token || parsed?.jwt;
      const headers =
        token && token !== "mock-token"
          ? { Authorization: `Bearer ${token}` }
          : undefined;

      const { data } = await axios.post(
        "/api/v1/ai/suggest-tags",
        { code: snippetCode },
        headers ? { headers } : undefined
      );

      setSuggestedTags(Array.isArray(data?.tags) ? data.tags : []);
    } catch (err) {
      const msg =
        err.response?.data?.error ||
        err.response?.data?.message ||
        "Could not suggest AI tags";
      toast.error(msg);
      console.error("suggest-tags failed:", err);
    } finally {
      setLoadingTags(false);
    }
  };

  const handleAddTag = (tag) => {
    const alreadyExist = task.tags?.some(
      (t) => t.toLowerCase() === tag.toLowerCase()
    );
    if (alreadyExist) return;

    updateTask(task._id, { tags: [...(task.tags || []), tag] });
    setSuggestedTags((prev) => prev.filter((t) => t !== tag));
  };

  return { suggestedTags, loadingTags, handleSuggestTags, handleAddTag };
};