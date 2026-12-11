import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaFacebookF, FaInstagram } from 'react-icons/fa6';
import {
  HiArrowLeft,
  HiArrowPath,
  HiArrowTopRightOnSquare,
  HiChevronLeft,
  HiChevronRight,
  HiGlobeAlt,
  HiPlay,
  HiShare,
} from 'react-icons/hi2';
import BottomNav from './BottomNav';
import LoadingSpinner from './LoadingSpinner';
import { api } from '../services/api';
import { useTenant } from '../context/TenantContext';
import { useLanguage } from '../context/LanguageContext';
import { getMediaUrl } from '../utils/mediaUrl';
import { shareContent } from '../utils/shareAndDownload';

const CAPTION_TRUNCATE_LIMIT = 150;

function formatPublishedDateTime(value) {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(parsed);
}

function normalizeSocialResponse(res) {
  const payload = res?.data && !Array.isArray(res.data) ? res.data : res;
  return {
    items: Array.isArray(payload?.items) ? payload.items : [],
    total: typeof payload?.total === 'number' ? payload.total : 0,
    hasMore: Boolean(payload?.hasMore),
    lastSyncedAt: typeof payload?.lastSyncedAt === 'string' ? payload.lastSyncedAt : null,
    configured: typeof payload?.configured === 'boolean' ? payload.configured : true,
  };
}

function SocialPostCard({ post, primaryColor, language }) {
  const [expanded, setExpanded] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [failedMedia, setFailedMedia] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  const rawMediaSlides =
    Array.isArray(post.carouselItems) && post.carouselItems.length > 0
      ? post.carouselItems
      : post.mediaUrl || post.thumbnailUrl
      ? [
          {
            id: post.originalPostId || post._id || 'media-0',
            mediaType: post.mediaType === 'VIDEO' || post.mediaType === 'REEL' ? 'VIDEO' : 'IMAGE',
            mediaUrl:
              post.mediaUrl ||
              (post.mediaType === 'VIDEO' || post.mediaType === 'REEL'
                ? null
                : post.thumbnailUrl),
            thumbnailUrl:
              post.thumbnailUrl ||
              (post.mediaType === 'VIDEO' || post.mediaType === 'REEL'
                ? null
                : post.mediaUrl),
          },
        ]
      : [];
  const mediaSlides = rawMediaSlides.map((slide) => {
    const isVideo = slide.mediaType === 'VIDEO' || slide.mediaType === 'REEL';
    return {
      ...slide,
      mediaUrl: getMediaUrl(
        slide.mediaUrl || (isVideo ? null : slide.thumbnailUrl),
      ),
      thumbnailUrl: getMediaUrl(
        slide.thumbnailUrl || (!isVideo ? slide.mediaUrl : null),
      ),
    };
  });

  const activeSlide = mediaSlides[slideIdx] || mediaSlides[0] || null;
  const caption = (post.caption || '').trim();
  const canExpand = caption.length > CAPTION_TRUNCATE_LIMIT || caption.split('\n').length > 3;
  const isFacebook = post.platform === 'facebook';
  const platformLabel = isFacebook ? 'Facebook' : 'Instagram';
  const publishedText = formatPublishedDateTime(post.publishedAt);

  useEffect(() => {
    setFailedMedia(false);
    setVideoFailed(false);
  }, [slideIdx, post.originalPostId]);

  const handleShare = (e) => {
    e.stopPropagation();
    shareContent({
      title: `${platformLabel} Update`,
      text: caption || platformLabel,
      url: post.permalink || window.location.href,
    });
  };

  return (
    <article className="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100 flex flex-col">
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0 shadow-xs"
            style={{ backgroundColor: isFacebook ? '#1877F2' : '#E4405F' }}
          >
            {isFacebook ? (
              <FaFacebookF className="w-4 h-4" />
            ) : (
              <FaInstagram className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-extrabold text-gray-900">{platformLabel}</span>
              <span
                className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: isFacebook ? '#1877F215' : '#E4405F15',
                  color: isFacebook ? '#1877F2' : '#E4405F',
                }}
              >
                {post.mediaType === 'REEL'
                  ? 'Reel'
                  : post.mediaType === 'VIDEO'
                  ? 'Video'
                  : post.mediaType === 'CAROUSEL_ALBUM'
                  ? 'Album'
                  : 'Post'}
              </span>
            </div>
            {publishedText && (
              <p className="text-[11px] font-semibold text-gray-400 truncate mt-0.5">
                {publishedText}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleShare}
          className="w-8 h-8 rounded-full bg-gray-50 border border-gray-100 flex items-center justify-center text-gray-500 active:scale-90 transition-transform"
          title={language === 'hi' ? 'शेयर करें' : 'Share'}
        >
          <HiShare className="w-4 h-4" />
        </button>
      </div>

      {/* Media Viewer */}
      {activeSlide &&
        (activeSlide.mediaUrl || activeSlide.thumbnailUrl) &&
        !failedMedia && (
        <div className="relative w-full bg-slate-900/5 overflow-hidden">
          {activeSlide.mediaType === 'VIDEO' &&
          activeSlide.mediaUrl &&
          !videoFailed ? (
            <div className="relative bg-black flex items-center justify-center max-h-[380px]">
              <video
                src={activeSlide.mediaUrl}
                poster={activeSlide.thumbnailUrl || undefined}
                onError={() => setVideoFailed(true)}
                controls
                playsInline
                preload="metadata"
                className="w-full max-h-[380px] object-contain"
              />
              <span className="pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/65 text-white text-[10px] font-bold">
                <HiPlay className="w-3 h-3" />
                <span>{post.mediaType === 'REEL' ? 'REEL' : 'VIDEO'}</span>
              </span>
            </div>
          ) : activeSlide.mediaType === 'VIDEO' ? (
            activeSlide.thumbnailUrl ? (
              <img
                src={activeSlide.thumbnailUrl}
                alt={caption.slice(0, 60) || platformLabel}
                onError={() => setFailedMedia(true)}
                className="w-full max-h-[380px] object-cover bg-gray-100"
              />
            ) : (
              <div className="relative bg-black flex h-48 items-center justify-center">
                <HiPlay className="w-12 h-12 text-white" />
              </div>
            )
          ) : (
            <img
              src={activeSlide.mediaUrl || activeSlide.thumbnailUrl}
              alt={caption.slice(0, 60) || platformLabel}
              onError={() => setFailedMedia(true)}
              className="w-full max-h-[380px] object-cover bg-gray-100"
            />
          )}

          {mediaSlides.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setSlideIdx((prev) => (prev - 1 + mediaSlides.length) % mediaSlides.length)
                }
                className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center backdrop-blur-xs active:scale-90"
                aria-label="Previous slide"
              >
                <HiChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSlideIdx((prev) => (prev + 1) % mediaSlides.length)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center backdrop-blur-xs active:scale-90"
                aria-label="Next slide"
              >
                <HiChevronRight className="w-4 h-4" />
              </button>
              <div className="absolute bottom-2.5 inset-x-0 flex items-center justify-center gap-1.5">
                {mediaSlides.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSlideIdx(idx)}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === slideIdx ? 'w-5 bg-white' : 'w-1.5 bg-white/60'
                    }`}
                    aria-label={`Slide ${idx + 1}`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Caption & Actions */}
      <div className="p-4 flex flex-col gap-3">
        {caption && (
          <div>
            <p
              className={`text-sm text-gray-800 leading-relaxed whitespace-pre-line ${
                !expanded && canExpand ? 'line-clamp-3' : ''
              }`}
            >
              {caption}
            </p>
            {canExpand && (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="mt-1 text-xs font-extrabold"
                style={{ color: primaryColor }}
              >
                {expanded
                  ? language === 'hi'
                    ? 'कम दिखाएं'
                    : 'Show less'
                  : language === 'hi'
                  ? 'पूरा पढ़ें'
                  : 'Read more'}
              </button>
            )}
          </div>
        )}

        {post.permalink && (
          <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-gray-400">
              {isFacebook
                ? language === 'hi'
                  ? 'फेसबुक पोस्ट'
                  : 'Facebook Post'
                : language === 'hi'
                ? 'इंस्टाग्राम पोस्ट'
                : 'Instagram Post'}
            </span>
            <a
              href={post.permalink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold text-white shadow-xs active:scale-95 transition-transform"
              style={{ backgroundColor: isFacebook ? '#1877F2' : '#E4405F' }}
            >
              <span>
                {language === 'hi'
                  ? `${platformLabel} पर देखें`
                  : `View on ${platformLabel}`}
              </span>
              <HiArrowTopRightOnSquare className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
      </div>
    </article>
  );
}

export default function SocialUpdatesPage() {
  const navigate = useNavigate();
  const { primaryColor } = useTenant();
  const { language } = useLanguage();

  const [activePlatform, setActivePlatform] = useState('all');
  const [posts, setPosts] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [isConfigured, setIsConfigured] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const loadFeed = useCallback(async (platformFilter, pageNum = 1, append = false) => {
    try {
      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
      }

      const raw = await api.getSocialPosts({
        platform: platformFilter,
        page: pageNum,
        limit: 10,
      });
      const res = normalizeSocialResponse(raw);
      setIsConfigured(res.configured);
      setHasMore(res.hasMore);
      setLastSyncedAt(res.lastSyncedAt);
      setPage(pageNum);
      setPosts((prev) => (append ? [...prev, ...res.items] : res.items));
    } catch (_) {
      if (!append) {
        setPosts([]);
        setHasMore(false);
      }
    } finally {
      setIsLoading(false);
      setIsLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    loadFeed(activePlatform, 1, false);
  }, [activePlatform, loadFeed]);

  const tabs = [
    { id: 'all', label: language === 'hi' ? 'सभी पोस्ट' : 'All Posts' },
    { id: 'facebook', label: 'Facebook' },
    { id: 'instagram', label: 'Instagram' },
  ];

  return (
    <div className="relative w-full h-screen flex flex-col bg-[#f8fafc] overflow-hidden pb-[72px]">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 shrink-0 bg-white border-b border-gray-100 shadow-xs z-20">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full bg-gray-50 border border-gray-200 flex items-center justify-center text-gray-700 hover:bg-gray-100 active:scale-95 transition-all shrink-0"
          >
            <HiArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-base font-extrabold text-[#1e293b] truncate leading-tight">
              {language === 'hi' ? 'सोशल मीडिया अपडेट्स' : 'Social Media Updates'}
            </h1>
            <p className="text-[11px] font-semibold text-gray-400 truncate">
              Facebook & Instagram{lastSyncedAt ? ` • ${formatPublishedDateTime(lastSyncedAt)}` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => loadFeed(activePlatform, 1, false)}
          disabled={isLoading}
          className="w-9 h-9 rounded-full bg-gray-50 border border-gray-200 flex items-center justify-center text-gray-700 hover:bg-gray-100 active:scale-95 transition-all shrink-0 disabled:opacity-50"
          title={language === 'hi' ? 'रीफ्रेश करें' : 'Refresh'}
        >
          <HiArrowPath className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Platform Filter Tabs */}
      <div className="bg-white px-4 py-2.5 border-b border-gray-100 shrink-0 flex items-center gap-2 overflow-x-auto scrollbar-hide">
        {tabs.map((tab) => {
          const isActive = activePlatform === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActivePlatform(tab.id)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap px-4 py-1.5 rounded-full text-xs font-extrabold transition-all ${
                isActive ? 'text-white shadow-xs' : 'bg-gray-100 text-gray-600'
              }`}
              style={isActive ? { backgroundColor: primaryColor } : {}}
            >
              {tab.id === 'facebook' && <FaFacebookF className="w-3 h-3" />}
              {tab.id === 'instagram' && <FaInstagram className="w-3.5 h-3.5" />}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Feed Content */}
      <div className="flex-1 overflow-y-auto w-full p-4">
        {isLoading ? (
          <LoadingSpinner
            message={
              language === 'hi'
                ? 'सोशल मीडिया पोस्ट लोड हो रहे हैं...'
                : 'Loading social media posts...'
            }
          />
        ) : posts.length > 0 ? (
          <div className="flex flex-col gap-4 pb-6 max-w-xl mx-auto">
            {posts.map((post) => (
              <SocialPostCard
                key={`${post.platform}:${post.originalPostId || post._id}`}
                post={post}
                primaryColor={primaryColor}
                language={language}
              />
            ))}

            {hasMore && (
              <button
                type="button"
                onClick={() => loadFeed(activePlatform, page + 1, true)}
                disabled={isLoadingMore}
                className="w-full py-3 rounded-xl font-extrabold text-sm text-white shadow-sm active:scale-[0.98] transition-all disabled:opacity-60"
                style={{ backgroundColor: primaryColor }}
              >
                {isLoadingMore
                  ? language === 'hi'
                    ? 'लोड हो रहा है...'
                    : 'Loading...'
                  : language === 'hi'
                  ? 'और पोस्ट देखें'
                  : 'Load More Posts'}
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center text-center p-8 bg-white rounded-2xl border border-gray-100 my-4 max-w-md mx-auto">
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center mb-3"
              style={{ backgroundColor: `${primaryColor}15`, color: primaryColor }}
            >
              <HiGlobeAlt className="w-7 h-7" />
            </div>
            <p className="text-gray-900 font-extrabold text-sm">
              {!isConfigured
                ? language === 'hi'
                  ? 'सोशल मीडिया फीड अभी सक्रिय नहीं है'
                  : 'Social Media Feed Not Enabled Yet'
                : language === 'hi'
                ? 'अभी कोई सोशल मीडिया पोस्ट उपलब्ध नहीं है'
                : 'No Social Media Posts Yet'}
            </p>
            <p className="text-gray-500 font-semibold text-xs mt-1 leading-relaxed">
              {language === 'hi'
                ? 'सुपरएडमिन से फेसबुक और इंस्टाग्राम जुड़ने के बाद नवीनतम पोस्ट यहां स्वतः दिखाई देंगी।'
                : 'Synced Facebook & Instagram posts from your Superadmin integration will appear here automatically.'}
            </p>
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
