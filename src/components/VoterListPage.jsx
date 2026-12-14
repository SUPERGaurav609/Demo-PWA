import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  HiArrowLeft,
  HiMagnifyingGlass,
  HiIdentification,
} from 'react-icons/hi2';
import { api } from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import BottomNav from './BottomNav';

export default function VoterListPage() {
  const navigate = useNavigate();
  const { language } = useLanguage();
  const [voters, setVoters] = useState([]);
  const [constituencies, setConstituencies] = useState([]);
  const [selectedConstituency, setSelectedConstituency] = useState('');
  const [boothFilter, setBoothFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [selectedVoter, setSelectedVoter] = useState(null);

  const loadVoters = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getVoters({
        search: search.trim() || undefined,
        constituency: selectedConstituency || undefined,
        boothNumber: boothFilter.trim() || undefined,
        page,
        limit,
      });
      const payload = res?.data ?? res;
      setVoters(payload?.items || []);
      setConstituencies(payload?.constituencies || []);
      setTotalPages(payload?.totalPages || 1);
      setTotal(payload?.total || 0);
    } catch (err) {
      console.error('Failed to load voter list:', err);
      setVoters([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [search, selectedConstituency, boothFilter, page, limit]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadVoters();
    }, 250);
    return () => clearTimeout(timer);
  }, [loadVoters]);

  return (
    <div className="min-h-screen bg-[#f8fafc] pb-20">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-white border-b border-gray-100 px-4 py-3 flex items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center text-gray-700 active:scale-95 shrink-0"
          >
            <HiArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-base font-extrabold text-gray-900">
              {language === 'hi' ? 'वोटर लिस्ट व EPIC खोज' : 'Voter List & EPIC Search'}
            </h1>
            <p className="text-[11px] text-gray-500">
              {language === 'hi'
                ? 'अपना EPIC नंबर, नाम या बूथ नंबर खोजें'
                : 'Search your EPIC number, name, or booth'}
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-orange-50 text-orange-700 border border-orange-100 text-[11px] font-bold whitespace-nowrap shrink-0">
          {total.toLocaleString('en-IN')} {language === 'hi' ? 'वोटर' : 'Voters'}
        </span>
      </div>

      <div className="p-4 space-y-3 max-w-4xl mx-auto">
        {/* Search & Filters */}
        <div className="bg-white p-3 rounded-2xl border border-gray-200 shadow-2xs space-y-2.5">
          <div className="relative">
            <HiMagnifyingGlass className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={
                language === 'hi'
                  ? 'EPIC नंबर, नाम, अभिभावक या बूथ नंबर डालें...'
                  : 'Search voter name, EPIC number, mobile, guardian or booth...'
              }
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={selectedConstituency}
              onChange={(e) => {
                setPage(1);
                setSelectedConstituency(e.target.value);
              }}
              className="w-full px-2.5 py-2 rounded-xl bg-gray-50 border border-gray-200 text-xs font-semibold text-gray-700 truncate"
            >
              <option value="">
                {language === 'hi' ? 'सभी क्षेत्र' : 'All Areas'}
              </option>
              {constituencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <input
              type="text"
              placeholder={language === 'hi' ? 'बूथ नं. (जैसे 102)' : 'Booth No. (102)'}
              value={boothFilter}
              onChange={(e) => {
                setPage(1);
                setBoothFilter(e.target.value);
              }}
              className="w-full px-2.5 py-2 rounded-xl bg-gray-50 border border-gray-200 text-xs font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-400 focus:bg-white"
            />
          </div>
        </div>

        {/* Table */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-2xs overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-xs text-gray-500 font-semibold">
              {language === 'hi' ? 'वोटर लिस्ट लोड हो रही है...' : 'Loading voter list...'}
            </div>
          ) : voters.length === 0 ? (
            <div className="p-8 text-center space-y-1">
              <HiIdentification className="w-8 h-8 text-gray-300 mx-auto" />
              <p className="text-sm font-bold text-gray-700">
                {language === 'hi' ? 'कोई वोटर रिकॉर्ड नहीं मिला' : 'No voter records found'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-max text-left border-collapse whitespace-nowrap text-xs sm:text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-bold text-gray-600 uppercase">
                    <th className="py-2.5 px-3.5">EPIC No.</th>
                    <th className="py-2.5 px-3.5">{language === 'hi' ? 'नाम' : 'Name'}</th>
                    <th className="py-2.5 px-3.5">{language === 'hi' ? 'पिता / पति' : 'Guardian'}</th>
                    <th className="py-2.5 px-3.5">{language === 'hi' ? 'विधानसभा' : 'Constituency'}</th>
                    <th className="py-2.5 px-3.5">{language === 'hi' ? 'बूथ / वार्ड' : 'Booth / Ward'}</th>
                    <th className="py-2.5 px-3.5">{language === 'hi' ? 'कार्य' : 'Works'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {voters.map((v) => (
                    <tr key={v._id} onClick={() => setSelectedVoter(v)} className="hover:bg-orange-50/30 transition-colors cursor-pointer" title="View voter details">
                      <td className="py-2.5 px-3.5 font-mono font-bold text-orange-700">{v.epicNumber}</td>
                      <td className="py-2.5 px-3.5 font-bold text-gray-900">{v.name}</td>
                      <td className="py-2.5 px-3.5 text-gray-600">{v.fatherOrHusbandName || '—'}</td>
                      <td className="py-2.5 px-3.5 text-gray-700 font-medium">{v.constituency}</td>
                      <td className="py-2.5 px-3.5 text-gray-600">
                        Booth {v.boothNumber || 'N/A'} {v.ward ? `• ${v.ward}` : ''}
                      </td>
                      <td className="py-2.5 px-3.5">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {v.workHistory?.length || 0}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {total > 0 && (
            <div className="px-3 py-2.5 border-t border-gray-200 bg-gray-50/60 flex items-center justify-between gap-2 text-[11px] sm:text-xs font-semibold text-gray-600">
              <div className="flex items-center gap-1.5 whitespace-nowrap">
                <span>
                  {(page - 1) * limit + 1}–{Math.min(page * limit, total)} / {total.toLocaleString('en-IN')}
                </span>
                <select
                  value={limit}
                  onChange={(e) => {
                    setLimit(Number(e.target.value));
                    setPage(1);
                  }}
                  className="px-1.5 py-1 rounded-lg border border-gray-300 bg-white text-[11px] font-semibold"
                >
                  {[10, 20, 50, 100].map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1 whitespace-nowrap">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="px-2 py-1 rounded-lg bg-white border border-gray-300 disabled:opacity-40"
                >
                  {language === 'hi' ? 'पिछला' : 'Prev'}
                </button>
                <span className="px-2 py-1 rounded-lg bg-orange-50 text-orange-700 font-bold border border-orange-100">
                  {page}/{totalPages}
                </span>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-2 py-1 rounded-lg bg-white border border-gray-300 disabled:opacity-40"
                >
                  {language === 'hi' ? 'अगला' : 'Next'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {selectedVoter && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setSelectedVoter(null)}>
          <section className="bg-white w-full sm:max-w-lg max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 mb-4">
              <div><p className="text-[11px] uppercase font-bold tracking-wider text-orange-600">Voter details</p><h2 className="text-xl font-extrabold text-gray-900">{selectedVoter.name || 'Voter'}</h2></div>
              <button onClick={() => setSelectedVoter(null)} className="w-9 h-9 rounded-full bg-gray-100 text-gray-600 text-xl" aria-label="Close">×</button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                ['EPIC / Voter ID', selectedVoter.epicNumber], ['Guardian', selectedVoter.fatherOrHusbandName],
                ['Age', selectedVoter.age], ['Gender', selectedVoter.gender], ['Mobile', selectedVoter.mobile],
                ['Address', selectedVoter.address], ['Constituency', selectedVoter.constituency],
                ['Booth', selectedVoter.boothNumber], ['Ward', selectedVoter.ward],
              ].filter(([, value]) => value !== null && value !== undefined && String(value).trim()).map(([label, value]) => (
                <div key={label} className="rounded-xl bg-gray-50 p-3"><p className="text-[11px] text-gray-500">{label}</p><p className="text-sm font-semibold text-gray-900 break-words">{value}</p></div>
              ))}
            </div>
            {selectedVoter.workHistory?.length > 0 && <div className="mt-5"><h3 className="font-extrabold text-gray-900 mb-2">Work history</h3><div className="space-y-2">{selectedVoter.workHistory.map((work, index) => <div key={work._id || index} className="rounded-xl border border-gray-100 p-3"><p className="font-bold text-sm">{work.title || 'Work'}</p><p className="text-xs text-gray-600 mt-1">{[work.description, work.department, work.status].filter(Boolean).join(' · ')}</p></div>)}</div></div>}
          </section>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
