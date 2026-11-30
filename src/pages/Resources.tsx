import React, { useState, useEffect, useMemo } from 'react';
import useSWR from 'swr';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sparkles,
  RotateCw,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Trash2,
  FileText,
  PlayCircle,
  Clock,
  CheckCircle2,
  AlertCircle,
  Plus,
  ExternalLink,
  Eye,
  Edit3,
  X,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  HelpCircle,
  Layers
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useUI } from '../contexts/UIContext';

export interface ResourceItem {
  id: string;
  title: string;
  resource_type: 'PDF' | 'youtube' | 'article' | string;
  topics: string[];
  ai_status: 'READY' | 'EXTRACTING' | 'FAILED' | '—';
  created_at: string;
  url?: string;
  is_premium?: boolean;
  author_name?: string;
  file_size?: string;
}

type SortField = 'title' | 'type' | 'status' | 'date';
type SortDirection = 'asc' | 'desc';
type TabFilter = 'ALL' | 'PDF' | 'YOUTUBE' | 'READY';

// Default initial resources requested by user
const INITIAL_RESOURCES: ResourceItem[] = [
  {
    id: 'res-1',
    title: 'Electrostatics Handwritten Notes',
    resource_type: 'PDF',
    topics: ['Physics • Electrostatics'],
    ai_status: 'READY',
    created_at: new Date(Date.now() - 3600000 * 24 * 2).toISOString(),
    url: 'https://example.com/electrostatics.pdf',
    file_size: '4.8 MB'
  },
  {
    id: 'res-2',
    title: 'Kinematics Formulas',
    resource_type: 'PDF',
    topics: ['Physics • Kinematics'],
    ai_status: 'EXTRACTING',
    created_at: new Date(Date.now() - 3600000 * 4).toISOString(),
    url: 'https://example.com/kinematics.pdf',
    file_size: '2.1 MB'
  },
  {
    id: 'res-3',
    title: 'Organic Chem One-Shot',
    resource_type: 'youtube',
    topics: ['Chemistry • GOC'],
    ai_status: '—',
    created_at: new Date(Date.now() - 3600000 * 24 * 7).toISOString(),
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
  }
];

export function Resources() {
  const { addToast } = useUI();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<TabFilter>('ALL');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  // Pagination State
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Modal States
  const [resourceToDelete, setResourceToDelete] = useState<ResourceItem | null>(null);
  const [previewResource, setPreviewResource] = useState<ResourceItem | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Local state for resources (loaded from cache + defaults)
  const [localResources, setLocalResources] = useState<ResourceItem[]>(() => {
    try {
      const stored = localStorage.getItem('examsimula_custom_resources');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Merge unique by ID
          const map = new Map<string, ResourceItem>();
          parsed.forEach((item: ResourceItem) => map.set(item.id, item));
          INITIAL_RESOURCES.forEach(item => {
            if (!map.has(item.id)) map.set(item.id, item);
          });
          return Array.from(map.values());
        }
      }
    } catch (e) {
      console.error(e);
    }
    return INITIAL_RESOURCES;
  });

  // Fetcher for study-resources from backend
  const fetcher = async () => {
    const token = localStorage.getItem('auth_token');
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000';
    try {
      const res = await fetch(`${apiUrl}/api/study-resources`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data) ? data : data.resources || [];
      }
    } catch {}
    return null;
  };

  const { data: apiData, isValidating, mutate } = useSWR('study-resources', fetcher, {
    revalidateOnFocus: true,
    dedupingInterval: 4000
  });

  // Merge API data with local storage
  const resources: ResourceItem[] = useMemo(() => {
    if (apiData && Array.isArray(apiData) && apiData.length > 0) {
      const map = new Map<string, ResourceItem>();
      apiData.forEach((item: any) => {
        map.set(String(item.id), {
          id: String(item.id),
          title: item.title || 'Untitled Resource',
          resource_type: item.resource_type || (item.data?.url?.includes('youtube') ? 'youtube' : 'PDF'),
          topics: item.topics || (item.exam_code ? [item.exam_code.toUpperCase()] : ['General']),
          ai_status: item.ai_status || (item.resource_type === 'PDF' ? 'READY' : '—'),
          created_at: item.created_at || new Date().toISOString(),
          url: item.data?.url || item.url,
          file_size: item.data?.file_size
        });
      });
      localResources.forEach(item => {
        if (!map.has(item.id)) map.set(item.id, item);
      });
      return Array.from(map.values());
    }
    return localResources;
  }, [apiData, localResources]);

  // Handle Delete
  const handleDeleteResource = async () => {
    if (!resourceToDelete) return;
    const id = resourceToDelete.id;
    setDeletingId(id);

    try {
      const token = localStorage.getItem('auth_token');
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000';
      await fetch(`${apiUrl}/api/study-resource/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      }).catch(() => {});

      // Remove from local state and localStorage
      const updated = localResources.filter(r => r.id !== id);
      setLocalResources(updated);
      try {
        localStorage.setItem('examsimula_custom_resources', JSON.stringify(updated));
      } catch {}

      addToast(`Resource "${resourceToDelete.title}" deleted successfully`, 'success');
      setResourceToDelete(null);
    } catch {
      addToast('Failed to delete resource', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  // Handle Generate Paper
  const handleGeneratePaper = (resource: ResourceItem) => {
    if (resource.ai_status !== 'READY') {
      addToast('Resource is still being analyzed by AI', 'warning');
      return;
    }
    addToast(`Launching AI Question Generator for ${resource.title}`, 'info');
    navigate(`/variant_gen?resource_id=${encodeURIComponent(resource.id)}&title=${encodeURIComponent(resource.title)}`);
  };

  // Sort & Filter
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
    setCurrentPage(1);
  };

  const filteredResources = useMemo(() => {
    return resources.filter(res => {
      // Tab filter
      if (activeTab === 'PDF' && res.resource_type.toUpperCase() !== 'PDF') return false;
      if (activeTab === 'YOUTUBE' && res.resource_type.toLowerCase() !== 'youtube') return false;
      if (activeTab === 'READY' && res.ai_status !== 'READY') return false;

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = res.title.toLowerCase().includes(q);
        const matchesTopic = res.topics.some(t => t.toLowerCase().includes(q));
        const matchesType = res.resource_type.toLowerCase().includes(q);
        return matchesTitle || matchesTopic || matchesType;
      }
      return true;
    });
  }, [resources, activeTab, searchQuery]);

  // Sort logic
  const sortedResources = useMemo(() => {
    return [...filteredResources].sort((a, b) => {
      let comparison = 0;
      if (sortField === 'title') {
        comparison = a.title.localeCompare(b.title);
      } else if (sortField === 'type') {
        comparison = a.resource_type.localeCompare(b.resource_type);
      } else if (sortField === 'status') {
        comparison = a.ai_status.localeCompare(b.ai_status);
      } else if (sortField === 'date') {
        comparison = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [filteredResources, sortField, sortDirection]);

  // Pagination
  const totalFiltered = sortedResources.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const paginatedResources = sortedResources.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );
  const startItemIndex = totalFiltered === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItemIndex = Math.min(currentPage * pageSize, totalFiltered);

  // Overall Catalog Metrics
  const totalCount = resources.length;
  const aiReadyCount = resources.filter(r => r.ai_status === 'READY').length;
  const extractingCount = resources.filter(r => r.ai_status === 'EXTRACTING').length;
  const videoCount = resources.filter(r => r.resource_type.toLowerCase() === 'youtube').length;

  return (
    <div className="space-y-6 flex-1 w-full max-w-7xl mx-auto pb-16 flex flex-col">
      {/* ============================================================ */}
      {/* Header & Primary CTA                                         */}
      {/* ============================================================ */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-3xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
              Study Resources
            </h1>
            <span className="px-2.5 py-0.5 bg-blue-50 dark:bg-blue-950/80 text-[#003fb1] dark:text-blue-400 border border-blue-200 dark:border-blue-800 font-bold text-xs rounded-full">
              {totalCount} Resources
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Browse and manage your teaching materials, study notes, videos, and AI question generation readiness.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => mutate()}
            disabled={isValidating}
            title="Refresh resource library"
            className="p-2.5 bg-white dark:bg-[#252b3b] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl shadow-sm transition-all disabled:opacity-50 cursor-pointer"
          >
            <RotateCw className={`w-4 h-4 ${isValidating ? 'animate-spin text-[#003fb1]' : ''}`} />
          </button>

          {/* Primary + Add Resource Button */}
          <button
            onClick={() => navigate('/add-resource')}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#003fb1] hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-sm transition-all shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            + Add Resource
          </button>
        </div>
      </div>

      {/* ============================================================ */}
      {/* Metric Quick Glance Cards                                   */}
      {/* ============================================================ */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#252b3b] border border-slate-200 dark:border-slate-700/70 rounded-2xl p-4.5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">
            Total Resources
          </p>
          <h4 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 mt-1">
            {totalCount}
          </h4>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">All uploaded materials</span>
        </div>

        <div className="bg-white dark:bg-[#252b3b] border border-slate-200 dark:border-slate-700/70 rounded-2xl p-4.5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">
            AI Ready PDFs
          </p>
          <h4 className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
            {aiReadyCount}
          </h4>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">Ready for question generation</span>
        </div>

        <div className="bg-white dark:bg-[#252b3b] border border-slate-200 dark:border-slate-700/70 rounded-2xl p-4.5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">
            Extracting Notes
          </p>
          <h4 className="text-2xl font-extrabold text-amber-500 dark:text-amber-400 mt-1">
            {extractingCount}
          </h4>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">In AI pipeline</span>
        </div>

        <div className="bg-white dark:bg-[#252b3b] border border-slate-200 dark:border-slate-700/70 rounded-2xl p-4.5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">
            Video Lessons
          </p>
          <h4 className="text-2xl font-extrabold text-[#003fb1] dark:text-blue-400 mt-1">
            {videoCount}
          </h4>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">YouTube video links</span>
        </div>
      </div>

      {/* ============================================================ */}
      {/* Filter Tabs & Search Bar                                    */}
      {/* ============================================================ */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#252b3b] border border-slate-200 dark:border-slate-700/70 rounded-2xl p-3 shadow-sm">
        {/* Tab Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {(
            [
              { id: 'ALL', label: 'All Resources' },
              { id: 'PDF', label: 'PDF / Notes' },
              { id: 'YOUTUBE', label: 'Video Lessons' },
              { id: 'READY', label: 'AI Ready' }
            ] as const
          ).map(tab => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                setCurrentPage(1);
                addToast(`Filtered by ${tab.label}`, 'info');
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#003fb1] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#2d3446]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search Field */}
        <div className="relative min-w-[260px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search resources by title or topic..."
            className="w-full pl-9 pr-8 py-1.5 text-xs bg-slate-50 dark:bg-[#1a1e29] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#003fb1] dark:focus:ring-blue-500 transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => {
                setSearchQuery('');
                setCurrentPage(1);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* ============================================================ */}
      {/* Resources Data Table                                         */}
      {/* ============================================================ */}
      <div className="bg-white dark:bg-[#252b3b] border border-slate-200 dark:border-slate-700/70 rounded-2xl shadow-sm overflow-hidden flex flex-col transition-colors">
        <div className="px-6 py-3.5 border-b border-slate-100 dark:border-slate-700/70 bg-slate-50/50 dark:bg-[#1e2330] flex flex-wrap gap-2 items-center justify-between">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
            Resources Library Catalog
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
            Showing <strong className="text-slate-800 dark:text-slate-200">{startItemIndex}{startItemIndex !== endItemIndex ? `-${endItemIndex}` : ''}</strong> of <strong className="text-slate-800 dark:text-slate-200">{totalFiltered}</strong> items
          </span>
        </div>

        <div className="overflow-x-auto min-h-[300px]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-[#1e2330] border-b border-slate-200 dark:border-slate-700/70 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider select-none">
                {/* 1. Resource Title */}
                <th
                  onClick={() => handleSort('title')}
                  className="p-4 cursor-pointer hover:text-[#003fb1] dark:hover:text-blue-400 transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Resource Title</span>
                    {sortField === 'title' ? (
                      sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-[#003fb1]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#003fb1]" />
                    ) : (
                      <ArrowUpDown className="w-3.5 h-3.5 opacity-40" />
                    )}
                  </div>
                </th>

                {/* 2. Type */}
                <th
                  onClick={() => handleSort('type')}
                  className="p-4 cursor-pointer hover:text-[#003fb1] dark:hover:text-blue-400 transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Type</span>
                    {sortField === 'type' ? (
                      sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-[#003fb1]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#003fb1]" />
                    ) : (
                      <ArrowUpDown className="w-3.5 h-3.5 opacity-40" />
                    )}
                  </div>
                </th>

                {/* 3. Linked Topics */}
                <th className="p-4">
                  <span>Linked Topics</span>
                </th>

                {/* 4. AI Status */}
                <th
                  onClick={() => handleSort('status')}
                  className="p-4 cursor-pointer hover:text-[#003fb1] dark:hover:text-blue-400 transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    <span>AI Status</span>
                    {sortField === 'status' ? (
                      sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-[#003fb1]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#003fb1]" />
                    ) : (
                      <ArrowUpDown className="w-3.5 h-3.5 opacity-40" />
                    )}
                  </div>
                </th>

                {/* 5. Actions */}
                <th className="p-4 text-right">
                  <span>Actions</span>
                </th>
              </tr>
            </thead>

            <tbody className="text-sm divide-y divide-slate-100 dark:divide-slate-700/60">
              {sortedResources.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center p-12 text-slate-500 dark:text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2 max-w-sm mx-auto">
                      <BookOpen className="w-8 h-8 text-slate-300 dark:text-slate-600" />
                      <p className="font-bold text-slate-700 dark:text-slate-300 text-sm">No resources found</p>
                      <p className="text-xs text-slate-400 dark:text-slate-400">
                        {searchQuery
                          ? `No matches for "${searchQuery}". Try a different keyword.`
                          : 'No resources match the selected filter. Click below to add a new resource.'}
                      </p>
                      <button
                        onClick={() => navigate('/add-resource')}
                        className="mt-2 px-4 py-2 bg-[#003fb1] text-white text-xs font-bold rounded-xl hover:bg-blue-800 transition-all cursor-pointer"
                      >
                        + Add Resource
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedResources.map(resource => {
                  const isPdf = resource.resource_type.toUpperCase() === 'PDF';
                  const isYouTube = resource.resource_type.toLowerCase() === 'youtube';
                  const isReady = resource.ai_status === 'READY';
                  const isExtracting = resource.ai_status === 'EXTRACTING';

                  return (
                    <tr
                      key={resource.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-[#202534] transition-colors group"
                    >
                      {/* 1. Resource Title */}
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isPdf
                              ? 'bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/60'
                              : 'bg-red-500 text-white shadow-xs'
                          }`}>
                            {isPdf ? <FileText className="w-5 h-5" /> : <PlayCircle className="w-5 h-5" />}
                          </div>
                          <div className="min-w-0 max-w-md">
                            <p className="font-bold text-slate-900 dark:text-slate-100 truncate text-sm">
                              {resource.title}
                            </p>
                            <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-400">
                              <span>
                                {isPdf
                                  ? (resource.file_size ? `${resource.file_size} • PDF Document` : 'PDF Document')
                                  : 'YouTube Lesson'}
                              </span>
                              <span>•</span>
                              <span>{new Date(resource.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 2. Type */}
                      <td className="p-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
                            isPdf
                              ? 'bg-red-50 text-red-700 dark:bg-red-950/70 dark:text-red-400 border border-red-200 dark:border-red-900/60'
                              : isYouTube
                              ? 'bg-slate-900 text-white dark:bg-slate-800 dark:text-slate-200 border border-slate-700'
                              : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                          }`}
                        >
                          {isPdf ? 'PDF' : isYouTube ? 'YouTube' : resource.resource_type.toUpperCase()}
                        </span>
                      </td>

                      {/* 3. Linked Topics */}
                      <td className="p-4">
                        <div className="flex flex-wrap gap-1.5 max-w-xs">
                          {resource.topics && resource.topics.length > 0 ? (
                            resource.topics.map((topic, i) => (
                              <span
                                key={i}
                                className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                              >
                                {topic}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </div>
                      </td>

                      {/* 4. AI Status */}
                      <td className="p-4 whitespace-nowrap">
                        {isReady ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/80 shadow-2xs">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>READY</span>
                          </span>
                        ) : isExtracting ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400 border border-amber-200/80 dark:border-amber-800/80 shadow-2xs">
                            <Clock className="w-3.5 h-3.5 animate-spin text-amber-600 dark:text-amber-400" />
                            <span>EXTRACTING</span>
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 font-bold px-2 text-base">
                            —
                          </span>
                        )}
                      </td>

                      {/* 5. Actions */}
                      <td className="p-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          {/* Generate Paper Button for Ready PDFs */}
                          {isPdf && isReady && (
                            <>
                              <button
                                onClick={() => {
                                  addToast(`Opening notes editor for "${resource.title}"`, 'info');
                                  navigate('/add-resource');
                                }}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-all cursor-pointer"
                                title="Edit AI extracted notes, formulas & examples"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit Notes</span>
                              </button>
                              <button
                                onClick={() => handleGeneratePaper(resource)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold shadow-xs hover:shadow transition-all cursor-pointer"
                                title="Generate exam paper using this PDF via AI"
                              >
                                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                                <span>Generate Paper</span>
                              </button>
                            </>
                          )}

                          {/* Disabled Button for Extracting PDFs */}
                          {isPdf && isExtracting && (
                            <button
                              disabled
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 text-xs font-semibold cursor-not-allowed border border-slate-200 dark:border-slate-700"
                              title="PDF is currently being extracted by AI. Question generation will unlock once ready."
                            >
                              <Clock className="w-3.5 h-3.5" />
                              <span>Disabled</span>
                            </button>
                          )}

                          {/* Preview Button for YouTube / Videos */}
                          {isYouTube && (
                            <button
                              onClick={() => {
                                if (resource.url) {
                                  window.open(resource.url, '_blank', 'noopener,noreferrer');
                                } else {
                                  addToast('No valid URL for preview', 'warning');
                                }
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-[#003fb1] dark:text-blue-400 border border-blue-200 dark:border-blue-800 text-xs font-bold transition-all cursor-pointer"
                              title="Preview YouTube video in new tab"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Preview</span>
                            </button>
                          )}

                          {/* Delete Button */}
                          <button
                            onClick={() => setResourceToDelete(resource)}
                            className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors cursor-pointer"
                            title="Delete Resource"
                          >
                            <Trash2 className="w-4 h-4" />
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

        {/* ============================================================ */}
        {/* Pagination Bar                                               */}
        {/* ============================================================ */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-700/60 bg-slate-50/50 dark:bg-[#1e2330] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <select
              value={pageSize}
              onChange={e => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="px-2 py-1 bg-white dark:bg-[#252b3b] border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 font-semibold focus:outline-none cursor-pointer"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              disabled={currentPage === 1}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 font-semibold text-slate-700 dark:text-slate-200">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              disabled={currentPage === totalPages}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* Delete Confirmation Modal                                    */}
      {/* ============================================================ */}
      <AnimatePresence>
        {resourceToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-[#252b3b] border border-slate-200 dark:border-slate-700 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-950/70 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Delete Resource?
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    Are you sure you want to delete <strong className="text-slate-800 dark:text-slate-200">"{resourceToDelete.title}"</strong>? This will permanently remove the resource and its syllabus topic mappings.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setResourceToDelete(null)}
                  disabled={Boolean(deletingId)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteResource}
                  disabled={Boolean(deletingId)}
                  className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {deletingId ? (
                    <>
                      <RotateCw className="w-3.5 h-3.5 animate-spin" />
                      Deleting...
                    </>
                  ) : (
                    'Delete Resource'
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
