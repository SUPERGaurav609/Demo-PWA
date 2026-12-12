import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { HiArrowLeft, HiNewspaper, HiShare, HiXMark } from 'react-icons/hi2';
import BottomNav from './BottomNav';
import LoadingSpinner from './LoadingSpinner';
import { api } from '../services/api';
import { useTenant } from '../context/TenantContext';
import { getMediaUrl } from '../utils/mediaUrl';
import { shareContent } from '../utils/shareAndDownload';

function getNewsImage(item) {
  const getPath = (value) => {
    if (typeof value === 'string') return value;
    if (value && typeof value === 'object') {
      return value.url || value.imageUrl || value.image || value.mediaUrl || '';
    }
    return '';
  };
  const galleryImage = Array.isArray(item.galleryImages)
    ? item.galleryImages.map(getPath).find(Boolean)
    : '';
  const imagePath =
    getPath(item.coverImageUrl) ||
    getPath(item.cover_image_url) ||
    getPath(item.coverImage) ||
    getPath(item.imageUrl) ||
    getPath(item.image) ||
    getPath(item.thumbnailUrl) ||
    galleryImage;

  return getMediaUrl(imagePath);
}

function getNewsList(response) {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.items)) return response.items;
  if (Array.isArray(response?.data?.items)) return response.data.items;
  return [];
}

export default function LatestUpdatesPage() {
  const navigate = useNavigate();
  const { primaryColor, secondaryColor } = useTenant();
  const [activeTab, setActiveTab] = useState('All');
  const [categories, setCategories] = useState(['All']);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [news, setNews] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [selectedArticle, setSelectedArticle] = useState(null);
  const loadingMoreRef = useRef(false);

  // Load dynamic categories
  useEffect(() => {
    const fetchCategories = async () => {
      const slug = api.getTenantSlug();
      if (!slug) return;
      try {
        const catRes = await api.getNewsCategories().catch(() => []);
        if (Array.isArray(catRes) && catRes.length > 0) {
          const list = catRes
            .filter((category) => {
              if (!category || typeof category !== 'object' || category.count == null) {
                return true;
              }
              const count = Number(category.count);
              return !Number.isFinite(count) || count > 0;
            })
            .map(c => c.category || c)
            .filter(Boolean);
          setCategories(['All', ...new Set(list)]);
        }
      } catch (err) {
        console.warn('Error fetching categories:', err);
      }
    };
    fetchCategories();
  }, []);

  useEffect(() => {
    let isCurrentRequest = true;
    let isFetching = false;
    const fetchNews = async ({ quiet = false } = {}) => {
      if (isFetching) return;
      isFetching = true;
      const slug = api.getTenantSlug();
      if (!slug) {
        setNews([]);
        if (!quiet) setIsLoading(false);
        isFetching = false;
        return;
      }

      try {
        if (!quiet) {
          setIsLoading(true);
          setNews([]);
        }
        const params = { page: 1, limit: 50 };
        if (activeTab !== 'All') {
          params.category = activeTab;
        }
        const res = await api.getNews(params);
        const list = getNewsList(res);
        const formatted = list.map(item => ({
          ...item,
          id: item._id || item.id,
          title: item.title,
          category: item.category || 'News',
          date: item.publishDate || item.publishedAt ? new Date(item.publishDate || item.publishedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Recent',
          thumbnail: getNewsImage(item),
          description: item.shortDescription || item.content || item.description || '',
          views: item.viewsCount || 0
        }));
        const responseBody = res?.data && !Array.isArray(res.data) ? res.data : res;
        const nextTotalPages = Number(responseBody?.totalPages) || 1;
        if (isCurrentRequest) {
          setNews((previous) => {
            if (!quiet) return formatted;
            const merged = new Map();
            [...formatted, ...previous].forEach((item) => {
              const key = String(item.id || item.articleUrl || '');
              if (key && !merged.has(key)) merged.set(key, item);
            });
            return [...merged.values()];
          });
          setTotalPages(nextTotalPages);
          if (!quiet) setPage(1);
        }
      } catch (err) {
        console.warn('Error fetching news:', err);
        if (isCurrentRequest && !quiet) setNews([]);
      } finally {
        isFetching = false;
        if (isCurrentRequest) setIsLoading(false);
      }
    };

    fetchNews();
    const refreshTimer = window.setInterval(
      () => fetchNews({ quiet: true }),
      60_000,
    );

    return () => {
      isCurrentRequest = false;
      window.clearInterval(refreshTimer);
    };
  }, [activeTab]);

  const loadMore = async () => {
    if (loadingMoreRef.current || page >= totalPages) return;
    loadingMoreRef.current = true;
    setIsLoadingMore(true);
    const requestedCategory = activeTab;
    const nextPage = page + 1;

    try {
      const params = { page: nextPage, limit: 50 };
      if (requestedCategory !== 'All') params.category = requestedCategory;
      const res = await api.getNews(params);
      const list = getNewsList(res);
      const formatted = list.map((item) => ({
        ...item,
        id: item._id || item.id,
        title: item.title,
        category: item.category || 'News',
        date: item.publishDate || item.publishedAt
          ? new Date(item.publishDate || item.publishedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
          : 'Recent',
        thumbnail: getNewsImage(item),
        description: item.shortDescription || item.content || item.description || '',
        views: item.viewsCount || 0,
      }));
      const responseBody = res?.data && !Array.isArray(res.data) ? res.data : res;
      const nextTotalPages = Number(responseBody?.totalPages) || nextPage;

      if (requestedCategory === activeTab) {
        setNews((previous) => {
          const known = new Set(previous.map((item) => String(item.id || item.articleUrl || '')));
          return [
            ...previous,
            ...formatted.filter((item) => !known.has(String(item.id || item.articleUrl || ''))),
          ];
        });
        setPage(nextPage);
        setTotalPages(nextTotalPages);
      }
    } catch (err) {
      console.warn('Could not load more news:', err);
    } finally {
      loadingMoreRef.current = false;
      setIsLoadingMore(false);
    }
  };

  const handleFeedScroll = (event) => {
    const element = event.currentTarget;
    if (element.scrollHeight - element.scrollTop - element.clientHeight < 500) {
      loadMore();
    }
  };

  const handleShare = (e, item) => {
    e.stopPropagation();
    shareContent({
      title: item.title,
      text: item.description,
      url: item.articleUrl || window.location.href,
    });
  };

  const filtered = news;

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setPage(1);
    setTotalPages(1);
    setSelectedArticle(null);
  };

  return (
    <div className="relative w-full h-screen flex flex-col bg-[#f8fafc] overflow-hidden pb-[72px]">
      
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 shrink-0 bg-white border-b border-gray-100 shadow-xs z-20">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button 
            onClick={() => navigate(-1)} 
            className="w-9 h-9 rounded-full bg-gray-50 border border-gray-200 flex items-center justify-center text-gray-700 hover:bg-gray-100 active:scale-95 transition-all shrink-0"
          >
            <HiArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-base font-extrabold text-[#1e293b] truncate leading-tight">
            Latest Updates
          </h1>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white px-4 py-3 border-b border-gray-100 shrink-0 shadow-sm z-10 flex gap-2 overflow-x-auto scrollbar-hide">
        {categories.map(tab => (
          <button
            key={tab}
            onClick={() => handleTabChange(tab)}
            className={`whitespace-nowrap px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
              activeTab === tab 
                ? 'text-white shadow-xs' 
                : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
            }`}
            style={activeTab === tab ? { backgroundColor: primaryColor } : {}}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto w-full p-4" onScroll={handleFeedScroll}>
        {isLoading ? (
          <LoadingSpinner message="समाचार एवं अपडेट्स लोड हो रहे हैं..." />
        ) : filtered.length > 0 ? (
          <div className="flex flex-col gap-4 pb-4">
            {filtered.map(item => (
              <div 
                key={item.id} 
                onClick={() => setSelectedArticle(item)}
                className="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100 flex gap-4 p-4 items-center active:scale-[0.98] transition-transform cursor-pointer"
              >
                <div className="relative w-20 h-20 rounded-xl overflow-hidden shrink-0 bg-gray-100 flex items-center justify-center">
                  <HiNewspaper className="w-7 h-7 text-gray-400" />
                  {item.thumbnail && (
                    <img
                      src={item.thumbnail}
                      alt={item.title}
                      onError={(event) => {
                        event.currentTarget.remove();
                      }}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="flex flex-col flex-1 min-w-0">
                  <span 
                    className="text-[0.62rem] font-black uppercase tracking-widest mb-1"
                    style={{ color: secondaryColor }}
                  >
                    {item.category}
                  </span>
                  <h3 className="text-xs sm:text-sm font-extrabold text-gray-900 leading-snug line-clamp-2 mb-1.5">{item.title}</h3>
                  <div className="flex items-center justify-between mt-auto">
                    <span className="text-[0.65rem] font-bold text-gray-400">{item.date}</span>
                    <button
                      onClick={(e) => handleShare(e, item)}
                      className="p-1 text-gray-400 hover:text-gray-700 active:scale-90"
                      title="Share"
                    >
                      <HiShare className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-48 text-center p-6 bg-white rounded-2xl border border-gray-100 my-4">
            <div 
              className="w-14 h-14 rounded-full flex items-center justify-center mb-2"
              style={{ backgroundColor: `${primaryColor}15`, color: primaryColor }}
            >
              <HiNewspaper className="w-7 h-7" />
            </div>
            <p className="text-gray-800 font-extrabold text-sm">No Updates Found</p>
            <p className="text-gray-400 font-semibold text-xs mt-0.5">Stay tuned for news and announcements.</p>
          </div>
        )}

        {isLoadingMore && (
          <div className="flex justify-center py-4">
            <LoadingSpinner message="More news loading..." />
          </div>
        )}
        {!isLoadingMore && page >= totalPages && filtered.length > 0 && (
          <p className="text-center text-xs text-gray-400 py-4">You have reached the latest available archive.</p>
        )}
      </div>

      <BottomNav />

      {selectedArticle && (
        <div
          className="fixed inset-0 z-[100] bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedArticle(null)}
        >
          <section
            className="bg-white w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sticky top-0 z-10 bg-white/95 backdrop-blur flex items-center justify-between px-4 py-3 border-b border-gray-100">
              <span className="font-extrabold text-sm text-gray-800">Article details & history</span>
              <button
                onClick={() => setSelectedArticle(null)}
                className="p-2 rounded-full bg-gray-100 text-gray-700"
                aria-label="Close article details"
              >
                <HiXMark className="w-5 h-5" />
              </button>
            </div>
            {selectedArticle.videoUrl ? (
              <video
                src={selectedArticle.videoUrl}
                poster={selectedArticle.thumbnail || undefined}
                controls
                playsInline
                preload="metadata"
                className="w-full max-h-80 bg-black"
              />
            ) : selectedArticle.thumbnail && (
              <img src={selectedArticle.thumbnail} alt="" className="w-full max-h-72 object-cover" />
            )}
            <div className="p-5">
              <p className="text-xs font-black uppercase tracking-widest mb-2" style={{ color: secondaryColor }}>
                {selectedArticle.category} {selectedArticle.sourceName ? `• ${selectedArticle.sourceName}` : ''}
              </p>
              <h2 className="text-xl font-extrabold leading-snug text-gray-900">{selectedArticle.title}</h2>
              <p className="text-sm leading-relaxed text-gray-700 mt-4 whitespace-pre-line">
                {selectedArticle.description || 'No summary was provided by the news feed.'}
              </p>
              <div className="mt-5 rounded-2xl bg-gray-50 p-4 text-xs text-gray-600 space-y-2">
                <p><strong>Published:</strong> {selectedArticle.publishedAt ? new Date(selectedArticle.publishedAt).toLocaleString() : selectedArticle.date}</p>
                <p><strong>Added to archive:</strong> {selectedArticle.createdAt ? new Date(selectedArticle.createdAt).toLocaleString() : 'Not available'}</p>
                <p><strong>Last feed update:</strong> {selectedArticle.fetchedAt ? new Date(selectedArticle.fetchedAt).toLocaleString() : selectedArticle.updatedAt ? new Date(selectedArticle.updatedAt).toLocaleString() : 'Not available'}</p>
                <p><strong>Region / language:</strong> {[selectedArticle.country, selectedArticle.language].filter(Boolean).join(' • ') || 'Not available'}</p>
              </div>
              <p className="text-xs text-gray-500 mt-4">
                The feed provides the summary available from its publisher. Open the original source for the complete article.
              </p>
              {selectedArticle.articleUrl && (
                <a
                  href={selectedArticle.articleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 block text-center rounded-xl px-4 py-3 text-white font-bold text-sm"
                  style={{ backgroundColor: primaryColor }}
                >
                  Open original article
                </a>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
