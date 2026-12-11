import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { storage } from '../services/storage';
import { api } from '../services/api';
import { useTenant } from '../context/TenantContext';
import { useLanguage } from '../context/LanguageContext';
import BottomNav from './BottomNav';
import LoadingSpinner from './LoadingSpinner';
import { getMediaUrl } from '../utils/mediaUrl';
import { 
  HiWrenchScrewdriver, 
  HiArrowLeft, 
  HiMapPin,
  HiXMark,
  HiCheck,
  HiFunnel,
  HiChevronRight
} from 'react-icons/hi2';

export default function MyAreaPage() {
  const navigate = useNavigate();
  const { primaryColor, secondaryColor } = useTenant();
  const { t } = useLanguage();
  const [userArea, setUserArea] = useState({
    district: '',
    assembly: '',
    block: '',
    panchayat: '',
    village: '',
    ward: '',
    booth: '',
    displayArea: ''
  });
  const [allWorks, setAllWorks] = useState([]);
  const [areaWorks, setAreaWorks] = useState([]);
  const [availableAreas, setAvailableAreas] = useState([]);
  const [selectedAreaFilter, setSelectedAreaFilter] = useState('ALL');
  const [showAreaFilterModal, setShowAreaFilterModal] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Helper to test if a string looks like a 24-character hexadecimal MongoDB ObjectId
  const isMongoId = (val) => Boolean(val && typeof val === 'string' && /^[0-9a-fA-F]{24}$/.test(val.trim()));

  useEffect(() => {
    const loadData = async () => {
      // 1. Fetch live citizen profile
      let user = storage.getUser() || {};
      let areaInfo = null;
      const token = storage.getToken();
      if (token) {
        try {
          const profileRes = await api.getCitizenProfile().catch(() => null);
          if (profileRes) {
            const freshUser = profileRes.profile || profileRes.data || profileRes;
            areaInfo = profileRes.area || null;
            user = { ...user, ...freshUser };
            storage.setUser(user);
          }
        } catch (e) {
          console.warn('Could not fetch live profile:', e);
        }
      }

      let userBlock = user.areaDetails?.block || user.block || '';
      let userPanchayat = user.areaDetails?.panchayat || user.panchayat || '';
      let userVillage = user.areaDetails?.village || user.village || '';
      let breadcrumbText = areaInfo?.breadcrumbText || (user.assembly && user.assembly.includes('➔') ? user.assembly : '');

      if (areaInfo?.breadcrumbs && Array.isArray(areaInfo.breadcrumbs)) {
        areaInfo.breadcrumbs.forEach(item => {
          const lvl = String(item.levelName || item.type || '').toLowerCase();
          if (lvl.includes('block') || item.levelOrder === 1) userBlock = item.name;
          else if (lvl.includes('panchayat') || item.levelOrder === 2) userPanchayat = item.name;
          else if (lvl.includes('village') || lvl.includes('gram') || item.levelOrder === 3) userVillage = item.name;
        });
      } else if (breadcrumbText && breadcrumbText.includes('➔')) {
        const parts = breadcrumbText.split('➔').map(s => s.trim()).filter(Boolean);
        if (parts[0]) userBlock = parts[0];
        if (parts[1]) userPanchayat = parts[1];
        if (parts[2]) userVillage = parts[2];
      }

      // Filter out any raw ObjectId that might have leaked into user.area
      if (isMongoId(userVillage)) userVillage = '';
      if (isMongoId(userPanchayat)) userPanchayat = '';
      if (isMongoId(userBlock)) userBlock = '';

      const userDistrict = isMongoId(user.district) ? '' : (user.district || user.city || '');
      const userAssembly = isMongoId(user.assembly) ? '' : (user.assembly || user.vidhanSabha || '');
      const userWard = isMongoId(user.ward) ? '' : (user.ward || '');
      const userBooth = isMongoId(user.booth) ? '' : (user.booth || '');
      const userAreaId = user.areaId || user.area?._id || user.area?.id || '';

      const displayList = [userBlock, userPanchayat, userVillage, userWard].filter(s => s && !isMongoId(s));
      const displayArea = displayList.length > 0 
        ? displayList.join(' ➔ ') 
        : (breadcrumbText && !breadcrumbText.includes('No area') ? breadcrumbText : (userAssembly || 'Local Constituency'));

      setUserArea({
        district: userDistrict,
        assembly: userAssembly,
        block: userBlock,
        panchayat: userPanchayat,
        village: userVillage,
        ward: userWard,
        booth: userBooth,
        displayArea
      });

      const slug = api.getTenantSlug();
      if (!slug) {
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);

        const [worksRes, areaTreeRes] = await Promise.all([
          api.getWorks({ limit: 100 }).catch(() => []),
          api.getAreaTree().catch(() => null)
        ]);

        const rawWorks = Array.isArray(worksRes) ? worksRes : (worksRes?.data || worksRes?.items || []);
        setAllWorks(rawWorks);

        // Extract flattened areas list from areaTree
        const areaNodes = [];
        const extractNodes = (nodes) => {
          if (!Array.isArray(nodes)) return;
          for (const n of nodes) {
            if (n && n.name) {
              areaNodes.push({
                id: n._id || n.id,
                name: n.name,
                levelName: n.levelId?.name || n.levelName || 'Area'
              });
            }
            if (n.children && n.children.length > 0) {
              extractNodes(n.children);
            }
          }
        };

        const treeData = areaTreeRes?.tree || areaTreeRes?.data?.tree || (Array.isArray(areaTreeRes) ? areaTreeRes : []);
        extractNodes(treeData);

        // Also collect area names mentioned in works if any
        rawWorks.forEach(w => {
          const wAreaName = w.area?.name || w.areaName;
          if (wAreaName && !areaNodes.some(a => a.name.toLowerCase() === wAreaName.toLowerCase())) {
            areaNodes.push({
              id: w.area?._id || w.areaId || wAreaName,
              name: wAreaName,
              levelName: 'कार्य क्षेत्र'
            });
          }
        });

        setAvailableAreas(areaNodes);

        // Initial filter based on user profile area if present
        const matchesUserArea = (item) => {
          if (!item) return false;

          if (userAreaId) {
            const itemAreaId = String(item.areaId || item.area?._id || item.area?.id || item.targetArea?._id || '');
            if (itemAreaId && itemAreaId === String(userAreaId)) {
              return true;
            }
          }

          const filters = [userWard, userVillage, userBooth, userBlock, userAssembly, userDistrict]
            .filter(Boolean)
            .map(s => String(s).toLowerCase().trim())
            .filter(s => s.length > 1);

          if (filters.length === 0) {
            return true; // Show all by default if user hasn't selected a specific area yet
          }

          const itemFields = [
            item.area?.name,
            item.areaName,
            item.location,
            item.targetArea?.name,
            item.constituency,
            item.ward,
            item.village,
            item.assembly,
            item.block,
            item.district
          ].filter(Boolean).map(s => String(s).toLowerCase().trim());

          const combinedItemText = `${itemFields.join(' ')} ${String(item.title || '').toLowerCase()}`;

          return filters.some(f => combinedItemText.includes(f));
        };

        const initialFiltered = rawWorks.filter(matchesUserArea);
        setAreaWorks(initialFiltered.length > 0 ? initialFiltered : rawWorks);
      } catch (err) {
        console.warn('Error fetching area data:', err);
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, []);

  // Filter change handler
  const handleSelectArea = (areaObj) => {
    if (!areaObj || areaObj === 'ALL') {
      setSelectedAreaFilter('ALL');
      setAreaWorks(allWorks);
      setUserArea(prev => ({
        ...prev,
        displayArea: 'सभी क्षेत्र (All Areas)'
      }));
    } else {
      setSelectedAreaFilter(areaObj.id || areaObj.name);
      setUserArea(prev => ({
        ...prev,
        displayArea: `${areaObj.levelName ? `${areaObj.levelName}: ` : ''}${areaObj.name}`
      }));

      const filterStr = String(areaObj.name).toLowerCase().trim();
      const areaIdStr = String(areaObj.id).trim();

      const filtered = allWorks.filter(item => {
        const itemAreaId = String(item.areaId || item.area?._id || item.area?.id || item.targetArea?._id || '');
        if (itemAreaId && itemAreaId === areaIdStr) return true;

        const itemFields = [
          item.area?.name,
          item.areaName,
          item.location,
          item.targetArea?.name,
          item.title,
          item.description
        ].filter(Boolean).map(s => String(s).toLowerCase().trim());

        return itemFields.some(f => f.includes(filterStr));
      });

      setAreaWorks(filtered);
    }
    setShowAreaFilterModal(false);
  };

  return (
    <div className="relative w-full h-screen flex flex-col bg-[#f8fafc] overflow-hidden pb-[72px]">
      
      {/* Top Header */}
      <div 
        className="shrink-0 px-4 pt-4 pb-6 relative overflow-hidden text-white"
        style={{ backgroundColor: primaryColor }}
      >
        <div className="flex items-center justify-between mb-2 relative z-10 gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button 
              onClick={() => navigate(-1)} 
              className="w-9 h-9 flex items-center justify-center rounded-full bg-white/20 hover:bg-white/30 active:scale-95 transition-all shrink-0 text-white"
            >
              <HiArrowLeft className="w-5 h-5 text-white" />
            </button>
            <h1 className="text-lg font-black text-white tracking-tight truncate">
              {t('myArea') || 'My Area'}
            </h1>
          </div>
          <button 
            onClick={() => setShowAreaFilterModal(true)} 
            className="text-xs font-bold text-white bg-white/20 hover:bg-white/30 px-3 py-1.5 rounded-xl backdrop-blur-xs active:scale-95 transition-all shrink-0 flex items-center gap-1.5 border border-white/20"
          >
            <HiFunnel className="w-3.5 h-3.5" />
            <span>Change Area</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 relative z-10 text-white/95 text-xs font-semibold px-1">
          <HiMapPin className="w-4 h-4 text-white shrink-0" />
          <p className="truncate">
            {userArea.displayArea || 'Local Constituency'}
          </p>
        </div>
      </div>

      {/* Main Content: Development Works in My Area Only */}
      <div className="flex-1 overflow-y-auto w-full p-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <HiWrenchScrewdriver className="w-5 h-5" style={{ color: primaryColor }} />
            <h2 className="text-base font-extrabold text-gray-900">
              {t('developmentWorks')} ({areaWorks.length})
            </h2>
          </div>
        </div>

        {isLoading ? (
          <div className="py-16 flex items-center justify-center">
            <LoadingSpinner message="क्षेत्रीय कार्य लोड हो रहे हैं..." />
          </div>
        ) : areaWorks.length > 0 ? (
          <div className="flex flex-col gap-3 pb-6">
            {areaWorks.map(work => {
              const statusText = work.status || 'Active';
              const isCompleted = String(statusText).toLowerCase().includes('complete');
              const isInProgress = String(statusText).toLowerCase().includes('progress') || String(statusText).toLowerCase().includes('ongoing');

              return (
                <div 
                  key={work._id || work.id} 
                  onClick={() => navigate(`/works/${work._id || work.id}`)}
                  className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs cursor-pointer active:scale-[0.99] transition-transform flex gap-3.5 hover:border-gray-200"
                >
                  <div className="w-20 h-20 rounded-xl overflow-hidden shrink-0 bg-gray-100 relative">
                    <img
                      src={getMediaUrl(work.coverImageUrl || work.img, '/highway_project.jpg')}
                      alt={work.title}
                      className="w-full h-full object-cover"
                      onError={(e) => { e.target.src = '/highway_project.jpg'; }}
                    />
                  </div>

                  <div className="flex-1 flex flex-col justify-between min-w-0">
                    <div>
                      <div className="flex items-center justify-between gap-1.5 mb-1.5 flex-wrap">
                        <span 
                          className={`text-[0.65rem] font-black px-2 py-0.5 rounded-md ${
                            isCompleted 
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                              : isInProgress
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {statusText}
                        </span>

                        <span className="text-[0.65rem] font-bold text-gray-400 truncate">
                          {work.area?.name || userArea.village || userArea.panchayat || userArea.block || 'Constituency'}
                        </span>
                      </div>

                      <p className="text-xs font-extrabold text-gray-900 line-clamp-2 leading-snug">
                        {work.title}
                      </p>
                    </div>

                    {work.description && (
                      <p className="text-[0.7rem] text-gray-500 font-medium line-clamp-1 mt-1">
                        {work.description}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white rounded-3xl p-8 text-center border border-dashed border-gray-200 shadow-xs mt-2">
            <HiWrenchScrewdriver className="w-10 h-10 text-gray-300 mx-auto mb-2" />
            <p className="text-sm font-bold text-gray-700">{t('ongoingWorksInfo') || 'आपके क्षेत्र में अभी कोई कार्य दर्ज नहीं है।'}</p>
            <p className="text-xs text-gray-500 mt-1.5 font-medium">
              {userArea.displayArea || 'No Area Specified'}
            </p>
          </div>
        )}
      </div>

      {/* Area Filter Bottom Sheet / Modal */}
      {showAreaFilterModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl max-h-[80vh] flex flex-col shadow-2xl overflow-hidden animate-slide-up">
            {/* Modal Header */}
            <div className="p-4 border-b border-gray-100 flex items-center justify-between shrink-0 bg-slate-50">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-orange-100 flex items-center justify-center text-[#f26522]">
                  <HiMapPin className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-gray-900">क्षेत्र चुनें (Filter Area)</h3>
                  <p className="text-[11px] text-gray-500 font-medium">उपलब्ध क्षेत्रों में से चुनें</p>
                </div>
              </div>
              <button 
                onClick={() => setShowAreaFilterModal(false)}
                className="w-8 h-8 rounded-full bg-gray-200/80 hover:bg-gray-300 flex items-center justify-center text-gray-600 transition-colors"
              >
                <HiXMark className="w-5 h-5" />
              </button>
            </div>

            {/* Area Options List */}
            <div className="p-4 overflow-y-auto space-y-2 flex-1">
              {/* Option 1: All Areas */}
              <button
                onClick={() => handleSelectArea('ALL')}
                className={`w-full p-3 rounded-2xl flex items-center justify-between border transition-all ${
                  selectedAreaFilter === 'ALL'
                    ? 'border-orange-500 bg-orange-50/70 text-orange-900 font-black shadow-xs'
                    : 'border-gray-200 hover:border-gray-300 bg-white text-gray-700 font-bold'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className={`w-3 h-3 rounded-full ${selectedAreaFilter === 'ALL' ? 'bg-[#f26522]' : 'bg-gray-300'}`} />
                  <div className="text-left">
                    <p className="text-xs">सभी क्षेत्र (All Areas)</p>
                    <p className="text-[10px] text-gray-400 font-normal">पूरे विधानसभा व क्षेत्र के सभी कार्य</p>
                  </div>
                </div>
                {selectedAreaFilter === 'ALL' && <HiCheck className="w-5 h-5 text-[#f26522]" />}
              </button>

              {/* Dynamic Added Areas */}
              {availableAreas.length > 0 ? (
                availableAreas.map((area) => {
                  const isSelected = selectedAreaFilter === area.id || selectedAreaFilter === area.name;
                  return (
                    <button
                      key={area.id || area.name}
                      onClick={() => handleSelectArea(area)}
                      className={`w-full p-3 rounded-2xl flex items-center justify-between border transition-all ${
                        isSelected
                          ? 'border-orange-500 bg-orange-50/70 text-orange-900 font-black shadow-xs'
                          : 'border-gray-200 hover:border-gray-300 bg-white text-gray-700 font-bold'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className={`w-3 h-3 rounded-full ${isSelected ? 'bg-[#f26522]' : 'bg-gray-300'}`} />
                        <div className="text-left">
                          <p className="text-xs">{area.name}</p>
                          <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 font-semibold">
                            {area.levelName || 'क्षेत्र'}
                          </span>
                        </div>
                      </div>
                      {isSelected ? (
                        <HiCheck className="w-5 h-5 text-[#f26522]" />
                      ) : (
                        <HiChevronRight className="w-4 h-4 text-gray-300" />
                      )}
                    </button>
                  );
                })
              ) : (
                <div className="py-6 text-center text-xs text-gray-400">
                  कोई अन्य क्षेत्र दर्ज नहीं है।
                </div>
              )}
            </div>

            {/* Bottom Actions */}
            <div className="p-3 bg-gray-50 border-t border-gray-100 flex items-center justify-between">
              <button
                onClick={() => {
                  setShowAreaFilterModal(false);
                  window.dispatchEvent(new CustomEvent('pwa_open_registration'));
                }}
                className="text-xs text-blue-600 font-bold hover:underline"
              >
                + अपना नया वार्ड/ब्लॉक दर्ज करें
              </button>
              <button
                onClick={() => setShowAreaFilterModal(false)}
                className="px-4 py-2 rounded-xl bg-gray-900 text-white font-bold text-xs"
              >
                बंद करें
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}

