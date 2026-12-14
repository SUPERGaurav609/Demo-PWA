import { storage } from './storage';
import { api } from './api';
import { getMediaUrl } from '../utils/mediaUrl';

const DB_NAME = 'jansampark-poster-library';
const DB_VERSION = 1;
const LEGACY_OWNER_KEY = 'poster_library_legacy_owner';
let databasePromise;

function getWorkspaceScope() {
  const user = storage.getUser() || {};
  const phone = String(user.mobile || user.phone || user.phoneNumber || '').replace(/\D/g, '');
  const tenant = api.getTenantSlug();
  const account = storage.getToken() ? (phone || 'account') : 'guest';
  return `${tenant}:${account}`;
}

function getLegacyItems(type) {
  try {
    const owner = localStorage.getItem(LEGACY_OWNER_KEY);
    if (owner && owner !== getWorkspaceScope()) return [];
  } catch (_) {}
  return type === 'posters' ? storage.getSavedPosters() : storage.getSavedUploads();
}

function openDatabase() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('IndexedDB unavailable'));
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('posters')) db.createObjectStore('posters', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('uploads')) db.createObjectStore('uploads', { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Could not open poster library'));
    }).catch((error) => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}

async function getAll(storeName) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, 'readonly').objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error || new Error('Could not read poster library'));
  });
}

async function getScopedAll(storeName) {
  const scope = getWorkspaceScope();
  const items = await getAll(storeName);
  return items.filter((item) => item.workspaceScope === scope);
}

async function put(storeName, value) {
  const scopedValue = { ...value, workspaceScope: getWorkspaceScope() };
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(scopedValue);
    tx.oncomplete = () => resolve(scopedValue);
    tx.onerror = () => reject(tx.error || new Error('Could not save to poster library'));
    tx.onabort = () => reject(tx.error || new Error('Poster library save was interrupted'));
  });
}

async function remove(storeName, id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error || new Error('Could not remove from poster library'));
  });
}

async function migrateLegacy(storeName, legacyItems) {
  const scope = getWorkspaceScope();
  const all = await getAll(storeName);
  const existing = all.filter((item) => item.workspaceScope === scope);
  // Adopt records created by older app versions on this device into the
  // currently signed-in account once; future accounts remain isolated.
  for (const item of all.filter((entry) => !entry.workspaceScope)) {
    await put(storeName, item);
  }
  if (existing.length) return getScopedAll(storeName);
  if (!legacyItems.length) return existing;
  const db = await openDatabase();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const objectStore = tx.objectStore(storeName);
    legacyItems.forEach((item) => {
      if (item?.id) objectStore.put({ ...item, workspaceScope: scope });
    });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error || new Error('Could not migrate saved designs'));
  });
  return getScopedAll(storeName);
}

async function uploadDataUrl(dataUrl, { kind, name }) {
  if (!dataUrl || !dataUrl.startsWith('data:')) return null;
  const blob = await (await fetch(dataUrl)).blob();
  const file = new File([blob], name || `poster-${Date.now()}.png`, { type: blob.type || 'image/png' });
  const formData = new FormData();
  formData.append('kind', kind);
  formData.append('name', name || file.name);
  formData.append('asset', file);
  return api.request('/poster-generator/workspace/assets', { method: 'POST', body: formData });
}

function remoteUrl(path) {
  return getMediaUrl(path, '');
}

async function syncWorkspaceLibrary() {
  const [posters, uploads] = await Promise.all([
    migrateLegacy('posters', getLegacyItems('posters')),
    migrateLegacy('uploads', getLegacyItems('uploads')),
  ]);
  try {
    if (storage.getToken() && !localStorage.getItem(LEGACY_OWNER_KEY)) {
      localStorage.setItem(LEGACY_OWNER_KEY, getWorkspaceScope());
    }
  } catch (_) {}
  if (!storage.getToken()) return { posters, uploads };

  try {
    for (const upload of uploads) {
      if (upload.serverId || !upload.src?.startsWith('data:')) continue;
      const record = await uploadDataUrl(upload.src, {
        kind: upload.kind === 'template' ? 'template' : 'photo',
        name: upload.name,
      });
      if (record?._id) {
        upload.serverId = record._id;
        upload.url = remoteUrl(record.fileUrl);
        await put('uploads', upload);
      }
    }

    for (const poster of posters) {
      if (poster.serverId) continue;
      let previewUrl = poster.thumbnail?.startsWith('http') ? poster.thumbnail : '';
      if (!previewUrl && poster.thumbnail?.startsWith('data:')) {
        const preview = await uploadDataUrl(poster.thumbnail, {
          kind: 'preview',
          name: `${poster.title || 'Poster'} preview.png`,
        });
        previewUrl = remoteUrl(preview?.fileUrl);
      }
      const uploadedBySrc = new Map(uploads.filter(item => item.serverId && item.url).map(item => [item.src, item.url]));
      const needsAsset = [poster.bgImage, ...(poster.photos || []).map(photo => photo.src)]
        .filter((src) => typeof src === 'string' && src.startsWith('data:'));
      if (needsAsset.some((src) => !uploadedBySrc.has(src))) continue;
      const photos = (poster.photos || []).map(photo => ({
        ...photo,
        src: photo.src?.startsWith('data:') ? (uploadedBySrc.get(photo.src) || '') : photo.src,
      }));
      const bgImage = poster.bgImage?.startsWith('data:')
        ? (uploadedBySrc.get(poster.bgImage) || '')
        : poster.bgImage;
      const designData = {
        ...poster,
        thumbnail: previewUrl,
        bgImage,
        photos,
        imagePath: '',
      };
      const saved = await api.request('/poster-generator/workspace/designs', {
        method: 'POST',
        body: { name: poster.title || 'Saved poster', previewUrl, designData },
      });
      if (saved?._id) {
        poster.serverId = saved._id;
        poster.thumbnail = previewUrl || poster.thumbnail;
        poster.bgImage = bgImage;
        poster.photos = photos;
        await put('posters', poster);
      }
    }

    const workspace = await api.request('/poster-generator/workspace', { method: 'GET' });
    const remoteItems = Array.isArray(workspace) ? workspace : [];
    for (const item of remoteItems) {
      if (item.kind === 'photo' || item.kind === 'template') {
        if (uploads.some(upload => upload.serverId === item._id)) continue;
        uploads.push({
          id: `server-${item._id}`,
          serverId: item._id,
          name: item.name || item.kind,
          kind: item.kind,
          src: remoteUrl(item.fileUrl),
          url: remoteUrl(item.fileUrl),
          createdAt: item.createdAt,
        });
      } else if (item.kind === 'design') {
        if (posters.some(poster => poster.serverId === item._id)) continue;
        posters.push({
          ...(item.designData || {}),
          id: `server-${item._id}`,
          serverId: item._id,
          title: item.name || 'Saved poster',
          thumbnail: remoteUrl(item.previewUrl),
          savedAt: item.createdAt,
        });
      }
    }
    await Promise.all([
      Promise.all(posters.map(item => put('posters', item))),
      Promise.all(uploads.map(item => put('uploads', item))),
    ]);
  } catch (error) {
    console.warn('Poster account sync is temporarily unavailable:', error);
  }

  return {
    posters: (await getScopedAll('posters')).sort((a, b) => new Date(b.updatedAt || b.savedAt || b.createdAt || 0) - new Date(a.updatedAt || a.savedAt || a.createdAt || 0)),
    uploads: (await getScopedAll('uploads')).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)),
  };
}

export const posterLibrary = {
  syncWorkspace: syncWorkspaceLibrary,
  async getPosters() {
    try {
      const list = await migrateLegacy('posters', getLegacyItems('posters'));
      return list.sort((a, b) => new Date(b.updatedAt || b.savedAt || b.createdAt || 0) - new Date(a.updatedAt || a.savedAt || a.createdAt || 0));
    } catch {
      return storage.getSavedPosters();
    }
  },
  async savePoster(poster) {
    try {
      const record = { ...poster, updatedAt: new Date().toISOString() };
      await put('posters', record);
      return this.getPosters();
    } catch {
      return storage.savePoster(poster);
    }
  },
  async deletePoster(id) {
    try {
      const saved = (await getScopedAll('posters')).find((item) => item.id === id);
      if (saved?.serverId && storage.getToken()) {
        try {
          await api.request(`/poster-generator/workspace/${encodeURIComponent(saved.serverId)}`, { method: 'DELETE' });
        } catch (error) {
          console.warn('Could not delete synced poster from account:', error);
        }
      }
      await remove('posters', id);
      return this.getPosters();
    } catch {
      return storage.deleteSavedPoster(id);
    }
  },
  async getUploads() {
    try {
      const list = await migrateLegacy('uploads', getLegacyItems('uploads'));
      return list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    } catch {
      return storage.getSavedUploads();
    }
  },
  async saveUpload(upload) {
    const record = { ...upload, createdAt: new Date().toISOString() };
    try {
      const db = await openDatabase();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('uploads', 'readwrite');
        const store = tx.objectStore('uploads');
        const request = store.getAll();
        request.onsuccess = () => {
          const scope = getWorkspaceScope();
          const all = request.result || [];
          const existing = all.filter((item) => item.workspaceScope === scope);
          const next = [record, ...existing.filter((item) => item.id !== record.id && item.src !== record.src)]
            .slice(0, 100)
            .map((item) => ({ ...item, workspaceScope: scope }));
          const otherScopes = all.filter((item) => item.workspaceScope !== scope);
          store.clear();
          otherScopes.forEach((item) => store.put(item));
          next.forEach((item) => store.put(item));
        };
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error || new Error('Could not save uploaded image'));
      });
      return this.getUploads();
    } catch {
      return storage.addSavedUpload(record);
    }
  },
  async deleteUpload(id) {
    try {
      const saved = (await getScopedAll('uploads')).find((item) => item.id === id);
      if (saved?.serverId && storage.getToken()) {
        try {
          await api.request(`/poster-generator/workspace/${encodeURIComponent(saved.serverId)}`, { method: 'DELETE' });
        } catch (error) {
          console.warn('Could not delete synced upload from account:', error);
        }
      }
      await remove('uploads', id);
      return this.getUploads();
    } catch {
      return storage.deleteSavedUpload(id);
    }
  },
};
