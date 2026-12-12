import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { HiArrowLeft, HiShare, HiXMark, HiChevronDown } from 'react-icons/hi2';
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

function formatDate(dateString) {
  if (!dateString) return 'Recent';
  try {
    return new Date(dateString).toLocaleDateString('en-GB', { 
      day: '2-digit', 
      month: 'short', 
      year: 'numeric' 
    });
  } catch {
    return 'Recent';
  }
}

function formatFullDate(dateString) {
  if (!dateString) return 'Not available';
  try {
    return new Date(dateString).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return 'Not available';
  }
}

export default function NewsReelPage() {
  const navigate = useNavigate();
  const { primaryColor } = useTenant();
  const [news, setNews] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showDetail, setShowDetail] = useState(false);
  const [detailIndex, setDetailIndex] = useState(null);
  const [categories, setCategories] = useState(['All']);
  const [activeCategory, setActiveCategory] = useState('All');
  const touchStartY = useRef(0);
  const touchEndY = useRef(0);
  const isSwipingRef = useRef(false);
  const feedContainerRef = useRef(null);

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

  const fetchNews = useCallback(async ({ quiet = false, category = activeCategory } = {}) => {
    const slug = api.getTenantSlug();
    if (!slug) {
      setNews([]);
      if (!quiet) setIsLoading(false);
      return;
    }

    try {
      if (!quiet) {
        setIsLoading(true);
        setNews([]);
      }
      const params = { page: 1, limit: 100 };
      if (category !== 'All') {
        params.category = category;
      }
      const res = await api.getNews(params);
      const list = getNewsList(res);
      const formatted = list.map(item => ({
        ...item,
        id: item._id || item.id,
        title: item.title,
        category: item.category || 'News',
        date: formatDate(item.publishDate || item.publishedAt),
        publishDate: item.publishDate || item.publishedAt,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
        fetchedAt: item.fetchedAt,
        thumbnail: getNewsImage(item),
        description: item.shortDescription || item.content || item.description || '',
        content: item.content || '',
        views: item.viewsCount || 0,
        author: item.author,
        tags: item.tags || [],
        areaId: item.areaId,
        sourceName: item.sourceName,
        articleUrl: item.articleUrl,
        country: item.country,
        language: item.language,
        city: item.city,
        district: item.district,
        state: item.state,
      }));
      if (!quiet) {
        setNews(formatted);
        setCurrentIndex(0);
      } else {
        setNews(prev => {
          const merged = new Map();
          [...formatted, ...prev].forEach((item) => {
            const key = String(item.id || item.articleUrl || '');
            if (key && !merged.has(key)) merged.set(key, item);
          });
          return [...merged.values()];
        });
      }
    } catch (err) {
      console.warn('Error fetching news:', err);
      if (!quiet) setNews([]);
    } finally {
      if (!quiet) setIsLoading(false);
    }
  }, [activeCategory]);

  useEffect(() => {
    fetchNews();
    const refreshTimer = window.setInterval(() => fetchNews({ quiet: true }), 60000);
    return () => window.clearInterval(refreshTimer);
  }, [activeCategory, fetchNews]);

  const handleTouchStart = (e) => {
    touchStartY.current = e.touches[0].clientY;
    isSwipingRef.current = true;
  };

  const handleTouchMove = (e) => {
    if (!isSwipingRef.current) return;
    touchEndY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = () => {
    if (!isSwipingRef.current) return;
    const deltaY = touchStartY.current - touchEndY.current;
    const threshold = 50;

    if (Math.abs(deltaY) > threshold) {
      if (deltaY > 0 && currentIndex < news.length - 1) {
        setCurrentIndex(prev => prev + 1);
      } else if (deltaY < 0 && currentIndex > 0) {
        setCurrentIndex(prev => prev - 1);
      }
    }
    isSwipingRef.current = false;
  };

  const handleWheel = (e) => {
    if (e.deltaY > 0 && currentIndex < news.length - 1) {
      setCurrentIndex(prev => prev + 1);
    } else if (e.deltaY < 0 && currentIndex > 0) {
      setCurrentIndex(prev => prev - 1);
    }
  };

  const handleCategoryChange = (category) => {
    setActiveCategory(category);
    setCurrentIndex(0);
    setShowDetail(false);
  };

  const handleShare = (e, item) => {
    e.stopPropagation();
    shareContent({
      title: item.title,
      text: item.description,
      url: item.articleUrl || window.location.href,
    });
  };

  const openDetail = (index) => {
    setDetailIndex(index);
    setShowDetail(true);
  };

  const closeDetail = () => {
    setShowDetail(false);
    setDetailIndex(null);
  };

  if (isLoading) {
    return (
      <div className="w-full h-screen flex items-center justify-center bg-[#f8fafc]">
        <LoadingSpinner message="समाचार लोड हो रहे हैं..." />
      </div>
    );
  }

  if (news.length === 0) {
    return (
      <div className="w-full h-screen flex flex-col items-center justify-center bg-[#f8fafc] p-4">
        <div className="w-20 h-20 rounded-full flex items-center justify-center mb-4" style={{ backgroundColor: `${primaryColor}15`, color: primaryColor }}>
          <HiChevronDown className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-extrabold text-gray-900">कोई समाचार नहीं</h2>
        <p className="text-gray-500 text-center mt-2 px-4">अभी इस श्रेणी में कोई समाचार उपलब्ध नहीं है।</p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden">
      {/* Category Tabs at Top */}
      <div className="sticky top-0 z-20 bg-black/80 backdrop-blur px-4 py-3 border-b border-white/10">
        <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-2">
          {categories.map(tab => (
            <button
              key={tab}
              onClick={() => handleCategoryChange(tab)}
              className={`whitespace-nowrap px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                activeCategory === tab
                  ? 'text-white shadow-lg'
                  : 'bg-white/10 text-white/70 hover:bg-white/20'
              }`}
              style={activeCategory === tab ? { backgroundColor: primaryColor } : {}}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Reel Feed */}
      <div
        ref={feedContainerRef}
        className="w-full h-full overflow-hidden touch-none"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onWheel={handleWheel}
      >
        {news.map((item, index) => (
          <div
            key={item.id || index}
            className={`w-full h-screen flex flex-col relative transition-transform duration-300 ease-out ${
              index === currentIndex ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
            }`}
            style={{
              transform: `translateY(${Math.max(-1, Math.min(1, index - currentIndex)) * 100}%)`,
            }}
            onClick={() => openDetail(index)}
          >
            {/* Background Image */}
            {item.thumbnail && (
              <img
                src={item.thumbnail}
                alt={item.title}
                className="absolute inset-0 w-full h-full object-cover"
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />
            )}

            {/* Dark Gradient Overlay */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />

            {/* Content */}
            <div className="relative z-10 flex-1 flex flex-col justify-end p-6 pb-24">
              {/* Category & Date */}
              <div className="flex items-center justify-between mb-3">
                <span
                  className="px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider text-white"
                  style={{ backgroundColor: primaryColor }}
                >
                  {item.category}
                </span>
                <span className="text-white/70 text-xs font-medium">{item.date}</span>
              </div>

              {/* Title */}
              <h2 className="text-xl sm:text-2xl font-extrabold text-white leading-tight mb-3 drop-shadow-lg">
                {item.title}
              </h2>

              {/* Description */}
              {item.description && (
                <p className="text-white/90 text-base leading-relaxed mb-4 line-clamp-3 drop-shadow">
                  {item.description}
                </p>
              )}

              {/* Stats Row */}
              <div className="flex items-center gap-6 mb-4">
                <div className="flex items-center gap-1.5 text-white/80 text-sm font-medium">
                  <HiShare className="w-4 h-4" />
                  <span>{item.views?.toLocaleString() || '0'} Views</span>
                </div>
                {item.author && (
                  <div className="flex items-center gap-1.5 text-white/80 text-sm font-medium">
                    <span>{item.author.name || 'Admin'}</span>
                  </div>
                )}
              </div>

              {/* Swipe Indicator */}
              <div className="fixed bottom-20 left-1/2 -translate-x-1/2 flex items-center gap-2 animate-bounce" style={{ animationDelay: '1s' }}>
                <div className="w-6 h-1 rounded-full bg-white/30" />
                <div className="w-6 h-1 rounded-full bg-white/50" />
                <div className="w-6 h-1 rounded-full bg-white/30" />
              </div>
            </div>

            {/* Share Button - Top Right */}
            <div className="absolute top-16 right-4 z-20">
              <button
                onClick={(e) => handleShare(e, item)}
                className="w-11 h-11 rounded-full bg-black/50 backdrop-blur flex items-center justify-center text-white hover:bg-black/70 active:scale-90 transition-all shadow-lg"
                aria-label="Share"
              >
                <HiShare className="w-5 h-5" />
              </button>
            </div>

            {/* Progress Indicator */}
            <div className="absolute top-12 left-4 right-4 z-20 flex gap-1">
              {news.map((_, i) => (
                <div
                  key={i}
                  className="h-1 rounded-full flex-1 transition-all duration-300"
                  style={{
                    backgroundColor: i === currentIndex ? primaryColor : 'rgba(255,255,255,0.3)',
                    width: i === currentIndex ? '30%' : '100%',
                  }}
                />
              ))}
            </div>
          </div>
        ))}

      </div>

      {/* Header */}
      <div className="fixed top-0 left-0 right-0 z-30 bg-gradient-to-b from-black/80 to-transparent px-4 py-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate(-1)}
            className="w-10 h-10 rounded-full bg-black/50 backdrop-blur flex items-center justify-center text-white hover:bg-black/70 active:scale-95 transition-all"
          >
            <HiArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-lg font-extrabold text-white drop-shadow">News Reels</h1>
          <div className="w-10" />
        </div>
      </div>

      {/* Bottom Nav */}
      <BottomNav />

      {/* Detail Modal */}
      {showDetail && detailIndex !== null && news[detailIndex] && (
        <div
          className="fixed inset-0 z-[100] bg-black/95 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={closeDetail}
        >
          <section
            className="bg-white w-full sm:max-w-3xl max-h-[95vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 bg-white/95 backdrop-blur flex items-center justify-between px-4 py-3 border-b border-gray-100">
              <span className="font-extrabold text-sm text-gray-800">Article Details & History</span>
              <button
                onClick={closeDetail}
                className="p-2 rounded-full bg-gray-100 text-gray-700"
                aria-label="Close article details"
              >
                <HiXMark className="w-5 h-5" />
              </button>
            </div>

            {news[detailIndex].videoUrl ? (
              <video
                src={news[detailIndex].videoUrl}
                poster={news[detailIndex].thumbnail || undefined}
                controls
                playsInline
                preload="metadata"
                className="w-full max-h-80 bg-black"
              />
            ) : news[detailIndex].thumbnail && (
              <img
                src={news[detailIndex].thumbnail}
                alt=""
                className="w-full max-h-72 object-cover"
              />
            )}

            <div className="p-5 space-y-4">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className="px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider text-white"
                  style={{ backgroundColor: primaryColor }}
                >
                  {news[detailIndex].category}
                </span>
                {news[detailIndex].sourceName && (
                  <span className="px-3 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                    {news[detailIndex].sourceName}
                  </span>
                )}
                {news[detailIndex].tags && news[detailIndex].tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 ml-auto">
                    {news[detailIndex].tags.slice(0, 3).map((tag, i) => (
                      <span key={i} className="px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-600">
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <h2 className="text-xl sm:text-2xl font-extrabold leading-snug text-gray-900">
                {news[detailIndex].title}
              </h2>

              <div className="prose prose-gray max-w-none text-gray-700 leading-relaxed whitespace-pre-wrap">
                {news[detailIndex].content || news[detailIndex].description || 'No detailed content available.'}
              </div>

              {/* History & Metadata Card */}
              <div className="mt-6 rounded-2xl bg-gray-50 p-4 text-sm text-gray-600 space-y-3 border border-gray-100">
                <h3 className="font-extrabold text-gray-900 text-sm uppercase tracking-wider">Article History & Metadata</h3>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="font-medium text-gray-500">Published:</span>
                    <span className="font-semibold text-gray-900">{formatFullDate(news[detailIndex].publishDate)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-medium text-gray-500">Added to Archive:</span>
                    <span className="font-semibold text-gray-900">{formatFullDate(news[detailIndex].createdAt)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-medium text-gray-500">Last Updated:</span>
                    <span className="font-semibold text-gray-900">{formatFullDate(news[detailIndex].updatedAt || news[detailIndex].fetchedAt)}</span>
                  </div>
                  {news[detailIndex].author && (
                    <div className="flex justify-between">
                      <span className="font-medium text-gray-500">Author:</span>
                      <span className="font-semibold text-gray-900">{news[detailIndex].author.name} {news[detailIndex].author.role ? `(${news[detailIndex].author.role})` : ''}</span>
                    </div>
                  )}
                  {news[detailIndex].areaId && (
                    <div className="flex justify-between">
                      <span className="font-medium text-gray-500">Area ID:</span>
                      <span className="font-semibold text-gray-900 font-mono text-xs">{news[detailIndex].areaId}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="font-medium text-gray-500">Region / Language:</span>
                    <span className="font-semibold text-gray-900">
                      {[news[detailIndex].country, news[detailIndex].state, news[detailIndex].district, news[detailIndex].city, news[detailIndex].language].filter(Boolean).join(' • ') || 'Not available'}
                    </span>
                  </div>
                  {news[detailIndex].articleUrl && (
                    <div className="flex justify-between pt-2 border-t border-gray-200">
                      <span className="font-medium text-gray-500">Source:</span>
                      <a href={news[detailIndex].articleUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-blue-600 hover:underline text-xs truncate max-w-[60%] block text-right">
                        Open Original Article
                      </a>
                    </div>
                  )}
                </div>
              </div>

              {news[detailIndex].articleUrl && (
                <a
                  href={news[detailIndex].articleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 block w-full text-center rounded-xl px-4 py-3 text-white font-bold text-sm shadow-lg"
                  style={{ backgroundColor: primaryColor }}
                >
                  Open Original Article
                </a>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
