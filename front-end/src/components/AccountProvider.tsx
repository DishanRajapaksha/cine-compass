import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Account, api, ApiError, resetCsrf, Settings } from '../services/accountService';
import { normalizeMovieListSettings } from '../lib/movieLists';
import { screeningRemindersKey } from '../lib/screeningReminders';
import { settingsChanges } from '../lib/settingsChanges';
import OpeningScreen from './OpeningScreen';
import { applySettings, settingsEvent, snapshot } from '../lib/accountStorage';

type AccountState = {savedReminders?:string;user:Account|null;status:string;error:string;busy:boolean;login:()=>Promise<void>;logout:()=>Promise<void>;
  omdb:{enabled:boolean; revision:number}; setOmdbEnabled:(userId:string, enabled:boolean)=>void};
const AccountContext = createContext<AccountState | null>(null);
export const useAccount = () => useContext(AccountContext);
const guestKey='cinecompass_guest_settings';
const activeKey='cinecompass_active_account';
const unchanged = (a:Record<string,string>, b:Record<string,string>) =>
  Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(key => a[key] === b[key]);
export default function AccountProvider({children}:{children:React.ReactNode}) {
  const [savedReminders,setSavedReminders]=useState<string>();
  const [user,setUser]=useState<Account|null>(null), [ready,setReady]=useState(false), [workspace,setWorkspace]=useState(0);
  const [status,setStatus]=useState(''), [error,setError]=useState(''), [busy,setBusy]=useState(false);
  const [omdb,setOmdb]=useState({enabled:false,revision:0});
  const current=useRef<Account|null>(null), revision=useRef(0), baseline=useRef<Record<string,string>>({}), blocked=useRef(false), writing=useRef(false);
  const guest=useRef<Record<string,string>>({});
  const restoreGuest=useCallback(() => {applySettings(guest.current);localStorage.removeItem(activeKey);current.current=null;setUser(null);setOmdb({enabled:false,revision:0});setWorkspace(n=>n+1);},[]);
  const load=useCallback(async (account:Account) => {
    const settings=await api<Settings>('/settings');
    if(settings.userId!==account.id) throw new Error('The account changed in another tab. Reload this page.');
    setSavedReminders(settings.values[screeningRemindersKey]);
    applySettings(settings.values);revision.current=settings.revision;baseline.current=snapshot();blocked.current=false;
    setOmdb(previous => ({enabled:settings.omdbConfigured === true,revision:previous.revision+1}));
    localStorage.setItem(activeKey,account.id);current.current=account;setUser(account);setWorkspace(n=>n+1);setStatus('Saved');setError('');
  },[]);
  useEffect(() => {
    let active=true;
    (async () => {
      try {
        const wasAccount=localStorage.getItem(activeKey);
        if (wasAccount) {
          guest.current=normalizeMovieListSettings(JSON.parse(localStorage.getItem(guestKey)||'{}'));
          applySettings(guest.current);
        } else {guest.current=snapshot();}
        localStorage.setItem(guestKey,JSON.stringify(guest.current));
        const {user:account}=await api<{user:Account|null}>('/auth/me');
        if (!active) return;
        if (account) await load(account);else localStorage.removeItem(activeKey);
        const url=new URL(window.location.href);
        if(url.searchParams.get('signin')==='failed') {
          url.searchParams.delete('signin');window.history.replaceState(window.history.state,'',url);
          setError('Heimdall sign-in could not be completed. Try again.');
        }
      } catch { if(active) setStatus('Account service unavailable. Browsing as a guest.'); }
      finally {if(active) setReady(true);}
    })();return () => {active=false;};
  },[load]);
  useEffect(() => {
    let timer:ReturnType<typeof setTimeout>;
    const save=async () => {
      if (!current.current || blocked.current || writing.current) return;
      const account=current.current, values=snapshot();
      if(unchanged(values,baseline.current)) {setStatus('Saved');return;}
      writing.current=true;setStatus('Saving…');
      let delay = 600;
      try {
        const change = settingsChanges(baseline.current, values, account.id, revision.current);
        const result = change ? await api<{revision:number}>(change.path, change.method, change.body)
          : {revision:revision.current};
        if(current.current?.id!==account.id) return;
        setSavedReminders(values[screeningRemindersKey]);
        revision.current=result.revision;baseline.current=values;
        setStatus(unchanged(snapshot(), values) ? 'Saved' : 'Pending sync');setError('');
      } catch(e) {
        if(e instanceof ApiError && e.status===401) {restoreGuest();resetCsrf();}
        if(e instanceof ApiError && (e.status===409 || e.status===403)) blocked.current=true;
        setStatus('Not synced');setError((e as Error).message);
        // A rejected payload cannot succeed unchanged. Retry after the next edit.
        if (e instanceof ApiError && (e.status === 400 || e.status === 413)) {
          if (unchanged(snapshot(), values)) return;
        } else delay = 3000;
      } finally {writing.current=false;}
      clearTimeout(timer);
      if(current.current && !blocked.current && !unchanged(snapshot(),baseline.current)) timer=setTimeout(save,delay);
    };
    const changed=() => {
      clearTimeout(timer);
      if(current.current) {if(unchanged(snapshot(),baseline.current)) {if (!writing.current && !blocked.current) {setStatus('Saved');setError('');} return;}setStatus(blocked.current?'Not synced':'Pending sync');timer=setTimeout(save,600);}
      else {guest.current=snapshot();localStorage.setItem(guestKey,JSON.stringify(guest.current));}
    };
    const online=()=>{changed();};
    const accountChanged=(event:StorageEvent)=>{if(event.key===activeKey && event.newValue!==current.current?.id) window.location.reload();};
    window.addEventListener('storage',accountChanged);
    window.addEventListener(settingsEvent,changed);window.addEventListener('online',online);
    return () => {clearTimeout(timer);window.removeEventListener('storage',accountChanged);window.removeEventListener(settingsEvent,changed);window.removeEventListener('online',online);};
  },[restoreGuest]);
  const run=async (action:()=>Promise<void>)=>{setBusy(true);setError('');try {await action();}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
  const state:AccountState={user,savedReminders,status,error,busy,omdb,
    setOmdbEnabled:(userId,enabled)=>{if(current.current?.id===userId) setOmdb(previous => ({enabled,revision:previous.revision+1}));},
    login:()=>run(async()=>{
      guest.current=snapshot();localStorage.setItem(guestKey,JSON.stringify(guest.current));
      window.location.assign('/api/auth/login');
    }),
    logout:()=>run(async()=>{if(writing.current) throw new Error('Wait for settings to finish saving, then sign out.');await api('/auth/logout','POST',{});resetCsrf();restoreGuest();setStatus('');}),
  };
  return <AccountContext.Provider value={state}>{ready ? <React.Fragment key={workspace}>{children}</React.Fragment> : <OpeningScreen/>}</AccountContext.Provider>;
}
