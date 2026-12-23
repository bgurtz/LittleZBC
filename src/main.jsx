import React, { useEffect, useMemo, useState, useRef, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import {
  onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signInWithPopup, signOut, updateProfile, sendPasswordResetEmail
} from 'firebase/auth';
import {
  addDoc, collection, doc, getDoc, getDocs, onSnapshot, orderBy, query,
  serverTimestamp, setDoc, updateDoc, where, runTransaction, deleteDoc, limit, writeBatch
} from 'firebase/firestore';
import { auth, db, firebaseReady, googleProvider } from './firebase';
import { Menu, X, Church, CalendarDays, Heart, Users, LogIn, LogOut, ArrowLeft, ShieldCheck, Megaphone, MapPin, Clock, Phone, Mail, ArrowRight, Plus, Check, Leaf, MessageCircle, HandHeart } from 'lucide-react';
import './style.css';
import { MemberManager, SpecialHoursEditor, SpecialHoursPublic } from './admin-tools';
import { AnnouncementEditor, AnnouncementFeed } from './announcement-tools';
import { sortHours, applyHoursChange, churchToday, formatDate } from './schedule';
import { ProfileEditor, PasswordEditor } from './profile-tools';
import { splitName } from './profile';
import { ChurchCalendar, EventManager, EventCard } from './calendar-tools';
import { occurrences, upcomingEvents, normalizeEvent, centralInstant, addDays, eventTime } from './calendar';
import { AuthModal } from './auth-modal';
import { canChangeAccountType, requestReset, authErrorMessage } from './account';
import { MemberCommunity } from './social-tools';
import { HelpBoard, HelpBoardAdmin } from './help-board-tools';
import { PrayerForm, PrayerList, usePrayers } from './prayer-tools';
import { careRole, canChangeCareRole, CARE_ROLES, REGULAR_PUBLIC } from './prayer';
import { NotificationSettings, NotificationAdmin, useNotificationDevice, usePushReady } from './notification-tools';
import { sendChurchPush } from './push-client';
import {ContentEditor,DEFAULT_CONTENT} from './content-tools';
import {VolunteerPage,VolunteerAdmin} from './volunteer-tools';
import {Archives,DailyScripture,ScriptureAdmin,useClock} from './lifecycle-tools';
import {DEFAULT_SCRIPTURE} from './scripture';
import {announcementExpired,occurrenceEnded} from './lifecycle';
import {AccountPhotoEditor} from './social-tools';
import {hasPermission,memberDirectoryAccess,staffAccess,isFullAdmin,canManageAccount,accessPayload} from './permissions';
import {accountServerReady,performAccountAction} from './account-service';
import {ChildrenPage,useMinistryClasses} from './children-tools';
import {Dashboard,MobileMemberNav} from './dashboard-tools';
import {prepareVideo} from './video-tools';
import {FellowshipPage} from './fellowship-tools';
import {AdminOverview} from './overview-tools';
import {ChurchLifePage,CelebrationEditor} from './engagement-tools';
import {configureSession} from './session';
import {DEFAULT_FEATURES,normalizeFeatures,effectiveFeatures,pageEnabled,lifeFeatures,permissionModule} from './features';
import {FeaturesContext,FeatureManager,useFeatures} from './feature-tools';

const defaultChurchInfo = {
  address: '11280 Highway 84 E, Zephyr, TX 76890',
  phone: '(325) 739-5981',
  email: 'zephyrbaptistchurch@gmail.com',
  sundayMorning: '9:30 AM – 12:00 PM',
  sundayEvening: '6:00 PM – 7:00 PM',
  wednesday: '5:30 PM – 8:00 PM',
};
const defaultGiving = { zelle: '', paypal: '', stripe: '' };

function App() {
  const now=useClock();
  const today=churchToday(new Date(now));
  const [scripture,setScripture]=useState(DEFAULT_SCRIPTURE);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authResolved,setAuthResolved]=useState(!auth);
  const [profileError,setProfileError]=useState('');
  const [restoreSlow,setRestoreSlow]=useState(false);
  const [publicBypass,setPublicBypass]=useState(false);
  const [featureSettings,setFeatureSettings]=useState(DEFAULT_FEATURES);
  const [featureReady,setFeatureReady]=useState(!db),[featureError,setFeatureError]=useState('');
  const features=useMemo(()=>effectiveFeatures(featureSettings),[featureSettings]);
  const lifeSettings=lifeFeatures(features);
  useEffect(()=>{if(!db)return;return onSnapshot(doc(db,'siteSettings','features'),{includeMetadataChanges:true},s=>{if(s.metadata.fromCache||s.metadata.hasPendingWrites)return;setFeatureSettings(v=>{const next=normalizeFeatures(s.data());return JSON.stringify(v)===JSON.stringify(next)?v:next;});setFeatureReady(true);setFeatureError('');},()=>{setFeatureReady(false);setFeatureError('Unable to verify church feature settings. Refresh to retry.');});},[]);
  const [authTarget,setAuthTarget]=useState(null);
  const [content,setContent]=useState(DEFAULT_CONTENT);
  const [authBusy, setAuthBusy] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [active, setActive] = useState(()=>new URLSearchParams(window.location.search).get('page') && ['events','volunteers','community','help','admin','children','dashboard','profile','prayer','about','giving','announcements','fellowship','life'].includes(new URLSearchParams(window.location.search).get('page'))?new URLSearchParams(window.location.search).get('page'):'home');
  const [calendarSelection,setCalendarSelection]=useState(null);
  const [navigation,setNavigation]=useState({section:new URLSearchParams(window.location.search).get('section')||'',key:0,item:new URLSearchParams(window.location.search).get('item')||''});
  const dashboardScroll=useRef(0),restoreDashboard=useRef(false);
  const initialRoute=useRef(false);
  const [calendarAdminFocus,setCalendarAdminFocus]=useState(0);
  const [events, setEvents] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [members, setMembers] = useState([]);
  const [giving, setGiving] = useState(defaultGiving);
  const [churchInfo, setChurchInfo] = useState(defaultChurchInfo);
  const [specialHours,setSpecialHours] = useState([]);
  const videoEnabled=false;
  const [notice, setNotice] = useState('');
  const [loadingData, setLoadingData] = useState(true);
  const approved = profile?.status === 'approved' && ['member','admin','owner'].includes(profile.role);
  const admin = isAdmin(profile);
  const staff=staffAccess(profile),directory=memberDirectoryAccess(profile),calendarStaff=features.calendar&&hasPermission(profile,'calendar');
  const {classes, error:classesError}=useMinistryClasses(featureReady&&features.children&&approved&&['admin','children','dashboard'].includes(active));
  const [accountReady,setAccountReady]=useState(false);
  useEffect(()=>{let alive=true;setAccountReady(false);if(admin&&active==='admin')accountServerReady().then(v=>{if(alive)setAccountReady(v);});return()=>{alive=false;};},[admin,active]);
  const prayerData=usePrayers(profile,user,featureReady&&features.prayer&&(active==='prayer'||active==='admin'));
  const pushReady=usePushReady(featureReady&&features.notifications&&admin,featureReady&&features.notifications&&!admin&&hasPermission(profile,'notifications'));

  useEffect(() => {
    if (!auth) return;
    let stopProfile = () => {};
    const stopAuth = onAuthStateChanged(auth, nextUser => {
      stopProfile();
      setUser(nextUser);setAuthResolved(!nextUser);setProfileError('');
      setProfile(null);
      setMembers([]);
      if (nextUser) {
        let verified=false;
        stopProfile = onSnapshot(doc(db, 'users', nextUser.uid), {includeMetadataChanges:true}, snap => {
          if(!verified&&snap.metadata.fromCache)return;
          verified=true;setProfile(snap.exists() ? snap.data() : null);setAuthResolved(true);setProfileError(snap.exists()?'':'Your member profile is not available yet. Contact an administrator if this persists.');
        }, e => { setProfile(null);setAuthResolved(true);setProfileError('Your saved sign-in could not be verified. Check your connection and retry.');console.warn('profile', e.message); });
      }
    });
    return () => { stopAuth(); stopProfile(); };
  }, []);

  useEffect(()=>{setRestoreSlow(false);if(authResolved)return;const timer=setTimeout(()=>setRestoreSlow(true),12000);return()=>clearTimeout(timer);},[authResolved]);

  useEffect(() => {
    if (!db) { setLoadingData(false); return; }
    const unsubscribers = [];
    const listen = (name, setter, sortField = 'createdAt') => {
      const q = query(collection(db, name), orderBy(sortField, 'desc'));
      unsubscribers.push(onSnapshot(q, (s) => setter(s.docs.map(d => ({ ...d.data(), id: d.id }))), (e) => console.warn(name, e.message)));
    };

    unsubscribers.push(onSnapshot(doc(db, 'siteSettings', 'public'), s => {
      setGiving({ ...defaultGiving, ...(s.exists() ? s.data().giving : {}) });
      const nextInfo = { ...defaultChurchInfo, ...(s.exists() ? s.data().churchInfo : {}) };
      setChurchInfo(previous => Object.keys(defaultChurchInfo).every(key => previous[key] === nextInfo[key]) ? previous : nextInfo);
      const nextContent={...DEFAULT_CONTENT,...(s.exists()?s.data().content:{})};
      setContent(previous=>JSON.stringify(previous)===JSON.stringify(nextContent)?previous:nextContent);
      setSpecialHours(sortHours(s.exists() ? s.data().specialHours : []));

      const nextScripture={...DEFAULT_SCRIPTURE,...(s.exists()?s.data().scripture:{})};setScripture(old=>JSON.stringify(old)===JSON.stringify(nextScripture)?old:nextScripture);
    }, e => console.warn('siteSettings', e.message)));
    setLoadingData(false);
    return () => unsubscribers.forEach(fn => fn());
  }, []);

  useEffect(()=>{setEvents([]);if(!db||!featureReady||!features.calendar)return;return onSnapshot(query(collection(db,'events'),orderBy('date','desc')),s=>setEvents(s.docs.map(d=>({...d.data(),id:d.id}))),e=>console.warn('events',e.message));},[featureReady,features.calendar]);
  useEffect(()=>{
    setAnnouncements([]);if(!db||!featureReady||!features.announcements)return;
    let current=[],legacy=[];
    const read=s=>s.docs.map(d=>({...d.data(),id:d.id}));
    const sync=()=>setAnnouncements([...new Map([...legacy,...current].map(a=>[a.id,a])).values()].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)));
    const a=onSnapshot(query(collection(db,'announcements'),where('expirationDate','>=',today),limit(100)),s=>{current=read(s);sync();},e=>console.warn('active announcements',e.message));
    const b=onSnapshot(query(collection(db,'announcements'),orderBy('createdAt','desc'),limit(12)),s=>{legacy=read(s).filter(a=>!a.expirationDate);sync();},e=>console.warn('legacy announcements',e.message));
    return()=>{a();b();};
  },[today,featureReady,features.announcements]);
  useEffect(() => {
    if (!db || !directory || !['admin','children','events','fellowship'].includes(active)) { setMembers([]); return; }
    const q=admin?collection(db,'users'):query(collection(db,'users'),where('role','in',['member','admin','owner']));
    return onSnapshot(q, s => setMembers(s.docs.map(d => ({ ...d.data(), id: d.id })).filter(m=>m.role!=='scheduler')), e => {setMembers([]);console.warn('members',e.message);});
  }, [directory,admin,active,user?.uid]);
  const [socialNames,setSocialNames]=useState([]);
  const needReportNames=featureReady&&(calendarStaff||(features.volunteer&&hasPermission(profile,'volunteer')))&&['events','admin','fellowship'].includes(active);
  useEffect(()=>{setSocialNames([]);if(!db||!needReportNames)return;return onSnapshot(query(collection(db,'socialProfiles'),limit(150)),s=>setSocialNames(s.docs.map(d=>({id:d.id,name:d.data().displayName}))),()=>{});},[needReportNames,user?.uid]);
  const reportMembers=[...new Map([...socialNames,...members].map(m=>[m.id,m])).values()];

  // Administrators load the full archive on demand; public home keeps recent data bounded.
  const [archiveAnnouncements,setArchiveAnnouncements]=useState([]);
  useEffect(()=>{if(!featureReady||!features.announcements||!hasPermission(profile,'announcements')||active!=='admin'){setArchiveAnnouncements([]);return;}return onSnapshot(query(collection(db,'announcements'),orderBy('createdAt','desc')),s=>setArchiveAnnouncements(s.docs.map(d=>({...d.data(),id:d.id}))),e=>console.warn('announcement archive',e.message));},[hasPermission(profile,'announcements'),active,featureReady,features.announcements]);
  const go = (page, selection=null) => {
    if(!pageEnabled(page,features)){page=approved?'dashboard':'home';selection=null;}

    if(active==='dashboard'&&page!=='dashboard')dashboardScroll.current=window.scrollY;
    const params=new URLSearchParams();if(page!=='home')params.set('page',page);if(selection?.section)params.set('section',selection.section);if(selection?.item)params.set('item',selection.item);
    window.history.replaceState(null,'','/'+(params.size?'?'+params.toString():''));
    if(page==='events')setCalendarSelection(selection?.key?{key:selection.key,date:selection.date}:null);
    if(page==='admin')setCalendarAdminFocus(0);
    restoreDashboard.current=page==='dashboard'&&active!=='dashboard'&&!selection?.section;
    setNavigation(v=>({section:selection?.section||'',item:selection?.item||'',key:v.key+1}));
    setActive(page);setMobileMenu(false);if(!restoreDashboard.current)window.scrollTo({top:0,behavior:'instant'});
  };
  useEffect(()=>{if(featureReady&&!pageEnabled(active,features))go(approved?'dashboard':'home');},[active,features,featureReady,approved]);
  useLayoutEffect(()=>{if(active!=='dashboard'||!restoreDashboard.current)return;restoreDashboard.current=false;const target=dashboardScroll.current;let done=false;const restore=()=>{if(done)return;if(document.documentElement.scrollHeight-window.innerHeight>=target){window.scrollTo({top:target,behavior:'instant'});done=true;}};restore();const obs=typeof ResizeObserver==='function'?new ResizeObserver(restore):null;obs?.observe(document.querySelector('main'));const timer=setTimeout(()=>{if(!done)window.scrollTo({top:target,behavior:'instant'});obs?.disconnect();},900);return()=>{done=true;clearTimeout(timer);obs?.disconnect();};},[active,navigation.key]);
  const openCommunity=()=>{if(approved||user){go('dashboard');return;}if(!authResolved){flash('Restoring your sign-in. Please try again in a moment.');return;}setAuthTarget('dashboard');setAuthMode('login');setAuthOpen(true);};
  useEffect(()=>{if(approved&&authTarget){initialRoute.current=true;go(authTarget);setAuthTarget(null);}},[approved,authTarget]);
  useEffect(()=>{if(!user){initialRoute.current=false;return;}if(approved&&authResolved&&!initialRoute.current){initialRoute.current=true;if(!authTarget&&active==='home'&&!publicBypass)go('dashboard');}},[user,approved,authResolved]);
  async function saveContent(values){await setDoc(doc(db,'siteSettings','public'),{content:values},{merge:true});flash('Website wording updated.');}
  const manageEvents=()=>{go('admin');setCalendarAdminFocus(v=>v+1);};
  const noticeTimer=useRef(null);
  const flash = (message) => { setNotice(message);window.clearTimeout(noticeTimer.current);noticeTimer.current=window.setTimeout(() => setNotice(''), 10000); };
  const notificationDevice=useNotificationDevice(user,approved&&featureReady&&features.notifications,flash,admin);
  async function afterPublish(saved,notify,kind,title,body,itemId) {
    if(!notify){flash(saved);return;}
    if(!pushReady){flash(saved+' Notification sender is not configured.');return;}
    try{
      const result=await sendChurchPush(user,{kind,...(itemId?{itemId}:{}),title:String(title||'Church update').slice(0,120),body:String(body||'Open LittleZBC to see the update.').slice(0,200)});
      flash(`${saved} Notifications: ${result.accepted} accepted, ${result.failed} failed, ${result.skipped} skipped.`);
    }catch(e){flash(saved+' Notification issue: '+e.message);}
  }

  async function register(e) {
    e.preventDefault(); setAuthBusy(true);
    const fd = new FormData(e.currentTarget); const firstName=fd.get('firstName').trim(); const lastName=fd.get('lastName').trim(); const name=[firstName,lastName].join(' '); const email = fd.get('email').trim(); const password = fd.get('password');
    if (!firstName || !lastName) {setAuthBusy(false);throw new Error('Enter both your first and last name.');}
    try {
      const savedSession=await configureSession(auth,fd.has('remember'));
      const result = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(result.user, { displayName: name });
      await setDoc(doc(db, 'users', result.user.uid), { name, firstName,lastName,email:result.user.email,contactEmail:result.user.email,role: 'member', status: 'pending', createdAt: serverTimestamp(), phone: '', careRole:'none' });
      setAuthOpen(false); flash('Your request was submitted. An administrator must approve your account before member features become available.'+(savedSession?'':' This browser could not save your sign-in across restarts.'));
    } catch (e) { throw new Error(authErrorMessage(e)); } finally { setAuthBusy(false); }
  }
  async function login(e) {
    e.preventDefault(); setAuthBusy(true); const fd = new FormData(e.currentTarget);
    try { const savedSession=await configureSession(auth,fd.has('remember')); await signInWithEmailAndPassword(auth, fd.get('email').trim(), fd.get('password')); setAuthTarget(v=>v||'dashboard'); setAuthOpen(false); flash(savedSession?'Welcome back.':'Welcome back. This browser could not save your sign-in across restarts.'); }
    catch (e) { throw new Error(authErrorMessage(e)); } finally { setAuthBusy(false); }
  }
  async function googleLogin(remember) {
    setAuthBusy(true);
    try {
      const savedSession=await configureSession(auth,remember);
      const result = await signInWithPopup(auth, googleProvider);
      const ref = doc(db, 'users', result.user.uid); const snap = await getDoc(ref);
      if (!snap.exists()) { const name=result.user.displayName || 'New member'; await setDoc(ref, { name,...splitName(name),email:result.user.email||'',contactEmail:result.user.email||'',role:'member',status:'pending',createdAt:serverTimestamp(),phone:'',careRole:'none' }); }
      setAuthTarget(v=>v||'dashboard');setAuthOpen(false); flash('Signed in. New accounts require administrator approval.'+(savedSession?'':' This browser could not save your sign-in across restarts.'));
    } catch (e) { throw new Error(authErrorMessage(e)); } finally { setAuthBusy(false); }
  }
  async function logout() {
    dashboardScroll.current=0;
    try{await notificationDevice.disable();}
    catch(e){if(!window.confirm('The device could not be unsubscribed. Disable notifications in your browser settings, or sign out anyway?'))return;}
    await signOut(auth);
    // Clear the in-memory Firestore cache on explicit sign-out, particularly
    // on devices shared by pastoral care staff and ordinary members.
    window.location.assign('/');
  }

  async function createItem(collectionName, payload) {
    try { await addDoc(collection(db, collectionName), { ...payload, createdAt: serverTimestamp(), createdBy: user.uid, authorName: profile?.name || user.displayName || 'Member' }); flash('Saved successfully.'); }
    catch (e) { flash(`Could not save: ${e.message}`); }
  }
  async function approveMember(member) {
    try { await updateDoc(doc(db, 'users', member.id), { status: 'approved' }); flash(`${member.name || member.email} approved.`); }
    catch (e) { flash(e.message); }
  }
  async function saveMemberAccess(member,payload){
    if(!admin||!user||member.id===user.uid)throw Error('Another administrator must assign your access.');
    const ref=doc(db,'users',member.id);
    await runTransaction(db,async tx=>{
      const snapshot=await tx.get(ref);
      if(!snapshot.exists()||snapshot.data().status!=='approved'||snapshot.data().role!==member.role)throw Error('Account changed. Reopen its permissions and try again.');
      const access=accessPayload(features.children?payload:{...payload,classIds:snapshot.data().classIds||[]},{...snapshot.data(),id:member.id});tx.update(ref,access);
      const staffPositions=access.positions.filter(v=>['teacher','aide'].includes(v));const mirror=doc(db,'ministryStaff',member.id);
      if(staffPositions.length&&access.classIds.length)tx.set(mirror,{name:snapshot.data().name,positions:staffPositions,classIds:access.classIds,active:true,updatedAt:serverTimestamp()});else tx.delete(mirror);
    });
    flash('Member positions, class assignments and permissions saved.');
  }
  async function changeMemberStatus(member,next){
    if(!canManageAccount(profile,user?.uid,member))throw Error('You cannot change this account.');
    const ref=doc(db,'users',member.id);
    await runTransaction(db,async tx=>{const snap=await tx.get(ref);if(!snap.exists()||snap.data().status!==member.status||snap.data().role!==member.role)throw Error('Account has changed. Refresh and try again.');tx.update(ref,{status:next});if(next!=='approved')tx.delete(doc(db,'celebrations',member.id));const p=snap.data(),titles=(p.positions||[]).filter(v=>['teacher','aide'].includes(v)),classes=p.classIds||[],mirror=doc(db,'ministryStaff',member.id);if(titles.length&&classes.length&&next==='approved')tx.set(mirror,{name:p.name,positions:titles,classIds:classes,active:true,updatedAt:serverTimestamp()});else tx.delete(mirror);});
  }
  async function accountAction(payload){if(!admin||!user)throw Error('Administrator access required.');return performAccountAction(user,payload);}
  async function updateMemberRole(member, role, care) {
    if (!db || !canChangeCareRole(profile,user?.uid,member) || !CARE_ROLES.includes(care) || !(member.role==='owner'?role==='owner':['member','admin'].includes(role))) {
      throw new Error('You cannot change this account type.');
    }
    const ref=doc(db,'users',member.id);
    await runTransaction(db,async tx=>{
      const snap=await tx.get(ref);
      if(!snap.exists())throw new Error('This account no longer exists.');
      const current={...snap.data(),id:snap.id};
      if(!canChangeCareRole(profile,user?.uid,current)||current.role!==member.role||careRole(current)!==careRole(member)) {
        throw new Error('The account was changed. Review the current role and try again.');
      }
      tx.update(ref,{role,careRole:care});
    });
    flash('Account type and care access updated.');
  }
  async function updateCareRole(member, role) {
    if(!db||!canChangeCareRole(profile,user?.uid,member)||!CARE_ROLES.includes(role))throw new Error('Another administrator must assign this care role.');
    const ref=doc(db,'users',member.id);
    await runTransaction(db,async tx=>{
      const snap=await tx.get(ref);
      if(!snap.exists())throw new Error('This account no longer exists.');
      const current={...snap.data(),id:snap.id};
      if(!canChangeCareRole(profile,user?.uid,current)||careRole(current)!==careRole(member))throw new Error('The account was changed. Review its current care role and try again.');
      tx.update(ref,{careRole:role});
    });
    flash('Care designation updated.');
  }
  async function resetPassword(email) {
    if(!auth)throw new Error('Firebase is not connected. Contact the church administrator.');
    return requestReset(address=>sendPasswordResetEmail(auth,address),email);
  }
  async function adminResetPassword(member) {
    if(!isAdmin(profile)||!user)throw new Error('Administrator access is required.');
    // Use only the stored sign-in identity, never the editable contact email.
    const snap=await getDoc(doc(db,'users',member.id));
    if(!snap.exists())throw new Error('This account no longer exists.');
    if(snap.data().email!==member.email)throw new Error('The sign-in email changed. Refresh and try again.');
    await resetPassword(snap.data().email);
    flash('Password reset email requested. Ask the member to check their inbox.');
  }
  async function saveGiving(e) {
    e.preventDefault(); const fd = new FormData(e.currentTarget);
    try { await setDoc(doc(db, 'siteSettings', 'public'), { giving: { zelle: fd.get('zelle').trim(), paypal: fd.get('paypal').trim(), stripe: fd.get('stripe').trim() } }, { merge: true }); flash('Giving links updated.'); }
    catch (e) { flash(e.message); }
  }

  async function saveChurchInfo(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const updated = Object.fromEntries(Object.keys(defaultChurchInfo).map(key => [key, String(fd.get(key) || '').trim()]));
    try {
      await setDoc(doc(db, 'siteSettings', 'public'), { churchInfo: updated }, { merge: true });
      flash('Church information updated.');
    } catch (e) { flash(e.message); }
  }

  async function saveProfile(uid,payload) {
    await updateDoc(doc(db,'users',uid),payload);
    flash('Profile updated.');
  }

  async function changeSpecialHours(change,notify=false) {
    if(change.kind!=='remove'){const {videoBlob,videoPending,...entry}=change.entry;const media=await prepareVideo({...entry,videoBlob},'special',entry.id,user);change={...change,entry:{...entry,...media}};}
    const ref = doc(db,'siteSettings','public');
    await runTransaction(db,async tx => {
      const snap=await tx.get(ref);
      const entries=applyHoursChange(snap.exists()?snap.data().specialHours:[],change);
      tx.set(ref,{specialHours:entries},{merge:true});
    });
    await afterPublish(change.kind==='remove'?'Special hours removed.':'Special hours saved.',notify,'hours',change.entry.label,change.kind==='remove'?'Special hours were removed. Open LittleZBC for the updated schedule.':'Special church hours have been updated. Tap to view.');
  }

  async function saveAnnouncement(id,payload,notify=false) {
    const ref=id?doc(db,'announcements',id):doc(collection(db,'announcements'));
    const {videoBlob,...data}=payload,media=await prepareVideo({...data,videoBlob},'announcement',ref.id,user);
    if(id)await updateDoc(ref,{...data,...media,updatedAt:serverTimestamp()});
    else await setDoc(ref,{...data,...media,createdAt:serverTimestamp(),createdBy:user.uid,authorName:profile?.name||user.displayName||'Administrator'});
    await afterPublish(id?'Announcement updated.':'Announcement published.',notify,'announcement',payload.title,'A church announcement has been updated. Tap to read it.',ref.id);
  }

  async function deleteAnnouncement(id) {
    await deleteDoc(doc(db,'announcements',id));
    flash('Announcement deleted.');
  }

  async function saveEvent(id,payload,notify=false) {
    const occurrenceDates = payload.repeat==='weekly' ? occurrences([{...payload,id:'new'}],payload.date,payload.repeatUntil).map(e=>e.date) : [payload.date];
    const rsvpCloseAt=Object.fromEntries(occurrenceDates.map(date=>[date,centralInstant(addDays(date,1),'00:00')]));
    if(id){
      const ref=doc(db,'events',id);
      await runTransaction(db,async tx=>{
        const snap=await tx.get(ref);
        if(!snap.exists())throw new Error('This event was removed. Refresh and try again.');
        const previous=normalizeEvent({id,...snap.data()});
        if(!previous||previous.date!==payload.date||previous.repeat!==payload.repeat||(previous.repeat==='weekly'&&previous.repeatUntil!==payload.repeatUntil))throw new Error('Event dates cannot be changed after publishing. Cancel and create a new event instead.');
        tx.update(ref,{...payload,occurrenceDates,rsvpCloseAt,updatedAt:serverTimestamp()});
      });
    }else{
      await addDoc(collection(db,'events'),{...payload,occurrenceDates,rsvpCloseAt,cancelled:false,cancelledDates:[],createdAt:serverTimestamp(),createdBy:user.uid,authorName:profile?.name||'Administrator'});
    }
    await afterPublish(id?'Event updated.':'Event published.',notify,'event',payload.title,'A church calendar event has been updated. Tap to view the calendar.');
  }
  async function cancelEvent(id,cancelled,notify=false,title='Church event'){
    const existing=events.find(e=>e.id===id);
    if(existing?.fellowship&&existing.mealShiftIds?.length){
      if(!features.volunteer)throw Error('Enable volunteer management to change this meal and its linked crew.');
      if(!hasPermission(profile,'volunteer'))throw Error('Volunteer permission is required to cancel or restore this meal and its linked crews.');
      const batch=writeBatch(db);batch.update(doc(db,'events',id),{cancelled,updatedAt:serverTimestamp()});for(const shiftId of existing.mealShiftIds)batch.update(doc(db,'volunteerShifts',shiftId),{cancelled});await batch.commit();
    }else await updateDoc(doc(db,'events',id),{cancelled,updatedAt:serverTimestamp()});
    await afterPublish(cancelled?'Event cancelled.':'Event restored.',notify,'event',title,cancelled?'This event or series has been cancelled. Check the church calendar.':'This event or series has been restored. Check the church calendar.');
  }
  async function toggleOccurrence(id,date,restore,notify=false,title='Church event'){
    const ref=doc(db,'events',id);
    await runTransaction(db,async tx=>{
      const snap=await tx.get(ref);
      if(!snap.exists())throw new Error('This event no longer exists.');
      const event=normalizeEvent({id,...snap.data()});
      if(!event||event.repeat!=='weekly'||event.cancelled||!occurrences([event],date,date).length)throw new Error('This date is not available to change.');
      const dates=new Set(event.cancelledDates);
      if(restore)dates.delete(date);else dates.add(date);
      tx.update(ref,{cancelledDates:[...dates].sort(),updatedAt:serverTimestamp()});
    });
    await afterPublish(restore?'Event date restored.':'Event date cancelled.',notify,'event',title,`${date}: event date ${restore?'restored':'cancelled'}. Check the church calendar.`);
  }

  if(!authResolved&&!authOpen&&(!publicBypass||active!=='home'))return <div className="page-wrap"><section className="admin-panel"><h2>Restoring My Church…</h2><p>Checking your saved sign-in.</p>{restoreSlow&&<><p>Still waiting for your connection. Your saved sign-in has not been cleared.</p><button className="btn btn-dark" onClick={()=>location.reload()}>Retry</button><button className="btn secondary-btn" onClick={()=>{setPublicBypass(true);go('home');}}>View public website</button></>}</section></div>;
  return <FeaturesContext.Provider value={features}><div className={"app-shell"+(approved?" signed-in":"")}>
    <header className="topbar"><a className="brand" href="#home" onClick={() => go('home')}><span className="brand-mark"><Church size={23}/></span><span><b>Zephyr Baptist Church</b><small>Zephyr, Texas · LittleZBC</small></span></a>
      <nav className={mobileMenu ? 'nav open' : 'nav'}>
        {approved&&<button className="admin-nav" onClick={()=>go('dashboard')}>My Church</button>}<button onClick={() => go('home')}>Home</button><button onClick={() => go('about')}>About</button>{features.calendar&&<button onClick={() => go('events')}>Events</button>}{features.giving&&<button onClick={() => go('giving')}>Giving</button>}
        {approved && <>{pageEnabled('community',features)&&<button onClick={() => go('community')}>Community</button>}{features.volunteer&&<button onClick={()=>go('volunteers')}>Volunteers</button>}{features.fellowship&&<button onClick={()=>go('fellowship')}>Fellowship</button>}{pageEnabled('life',features)&&<button onClick={()=>go('life')}>Church Life</button>}{features.help&&<button onClick={()=>go('help')}>Helping Hands</button>}{features.children&&<button onClick={()=>go('children')}>Children</button>}</>}{features.prayer&&(approved||REGULAR_PUBLIC)&&<button onClick={()=>go('prayer')}>Prayer</button>}
        {staff && <button onClick={() => go('admin')} className="admin-nav">{admin?'Admin':'Staff'}</button>}
        {user && <button onClick={()=>go('profile')}>My profile</button>}
        {user ? <button className="nav-account" onClick={logout}><LogOut size={15}/> Sign out</button> : <button className="nav-account" onClick={() => { setAuthMode('login'); setAuthOpen(true); }}><LogIn size={15}/> Member sign in</button>}
      </nav><button className="menu-toggle" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Toggle navigation">{mobileMenu ? <X/> : <Menu/>}</button>
    </header>

    {!firebaseReady && <div className="setup-banner">Firebase configuration is incomplete. Check the Firebase web app settings in <b>.env.local</b> (or your hosting environment), then restart or rebuild the site.</div>}
    {profileError&&user&&<div className="setup-banner">{profileError} <button className="text-link" onClick={()=>location.reload()}>Retry</button></div>}
    {notice && <div className="toast" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss">×</button></div>}

    {user&&profile&&['suspended','deleting','deleted'].includes(profile.status)&&<div className="setup-banner">Your member access is {profile.status==='suspended'?'suspended':'locked for account removal'}. Contact a church administrator.</div>}
    <main>{featureError&&<div className="setup-banner">{featureError}</div>}{!featureReady?<PageWrap><p>Loading church settings…</p></PageWrap>:pageEnabled(active,features)?<>
      {approved&&active!=='dashboard'&&<div className="dashboard-back"><button className="btn secondary-btn" onClick={()=>go('dashboard')}><ArrowLeft size={18}/> Back to My Church</button></div>}
      {active==='dashboard'&&(approved&&user?<PageWrap><Dashboard key={user.uid} user={user} profile={profile} events={events} specialHours={features.calendar?specialHours:[]} announcements={announcements.filter(a=>!announcementExpired(a,now))} scripture={scripture} lifeSettings={lifeSettings} now={now} classes={classes} go={go} focus={navigation.section}/></PageWrap>:<Locked user={user} loading={!authResolved} onLogin={()=>{setAuthTarget('dashboard');setAuthMode('login');setAuthOpen(true);}}/>)}
      {active==='life'&&(approved&&user?<PageWrap><SectionTitle eyebrow="CHURCH FAMILY" title="Church Life" text="Celebrate, encourage one another, and grow together."/><ChurchLifePage key={user.uid+'-'+navigation.key} user={user} profile={profile} settings={lifeSettings} now={now} go={go} initialSection={navigation.section}/></PageWrap>:<Locked user={user} loading={!authResolved} onLogin={()=>{setAuthTarget('life');setAuthMode('login');setAuthOpen(true);}}/>)}
      {active==='announcements'&&<PageWrap><AnnouncementFeed announcements={announcements.filter(a=>!announcementExpired(a,now))} full focusId={navigation.item}/></PageWrap>}
      {active==='fellowship'&&(approved&&user?<PageWrap><SectionTitle eyebrow="FELLOWSHIP" title="Church meals & potlucks" text="Gather around the table. Everyone is welcome, whether or not you bring something."/><FellowshipPage key={user.uid+'-'+navigation.key} user={user} profile={profile} events={events} now={now} churchInfo={churchInfo} members={reportMembers} go={go} initialManage={navigation.section==='manage'} initialItem={navigation.item} onCancel={cancelEvent} pushReady={pushReady}/></PageWrap>:<Locked user={user} loading={!authResolved} onLogin={()=>{setAuthTarget('fellowship');setAuthMode('login');setAuthOpen(true);}}/>)}
      {active === 'home' && <Home now={now} scripture={scripture} specialHours={features.calendar?specialHours:[]} churchInfo={churchInfo} events={events} announcements={announcements.filter(a=>!announcementExpired(a,now))} go={go} content={content} openLogin={openCommunity} openVolunteers={()=>{if(approved)go('volunteers');else if(user)go('dashboard');else{setAuthTarget('volunteers');setAuthMode('login');setAuthOpen(true);}}}/>} 
      {active === 'about' && <About now={now} content={content} specialHours={features.calendar?specialHours:[]} churchInfo={churchInfo}/>}
      {active === 'events' && <PageWrap><SectionTitle eyebrow="CHURCH CALENDAR" title="Gather, grow, and connect" text="Find upcoming events, save dates to your calendar, and let us know if you can attend."/><ChurchCalendar now={now} pushReady={pushReady} key={calendarSelection?.key||'calendar'} events={events} specialHours={features.calendar?specialHours:[]} churchInfo={churchInfo} user={user} approved={approved} admin={calendarStaff} members={reportMembers} initialSelection={calendarSelection} onToggleOccurrence={toggleOccurrence} onManage={manageEvents}/></PageWrap>}
      {active === 'giving' && <GivingPage content={content} giving={giving}/>}
      {active === 'community' && (approved&&user ? <PageWrap><SectionTitle eyebrow="MEMBER COMMUNITY" title="Church family" text="Share moments and encouragement with your church family."/><MemberCommunity key={user.uid+'-'+navigation.key} profile={profile} user={user} initialPage={['inbox','friends','profile'].includes(navigation.section)?navigation.section:'feed'}/></PageWrap> : <Locked user={user} loading={!authResolved} onLogin={() => {setAuthTarget(active);setAuthMode('login');setAuthOpen(true);}}/>)}
      {active==='help'&&(approved&&user?<PageWrap><SectionTitle eyebrow="SERVING OUR CHURCH FAMILY" title="Helping Hands" text="Ask for help, offer your time and share useful items with one another."/><HelpBoard initialItem={navigation.item} now={now} key={user.uid} profile={profile} user={user}/></PageWrap>:<Locked user={user} loading={!authResolved} onLogin={()=>{setAuthTarget('help');setAuthMode('login');setAuthOpen(true);}}/>)}
      {active==='volunteers'&&(approved&&user?<PageWrap><SectionTitle eyebrow="SERVE TOGETHER" title="Volunteer opportunities" text="Choose a way to serve, confirm your shift, and check in on the day."/><VolunteerPage key={user.uid+'-'+navigation.key} profile={profile} user={user} initialMine={navigation.section==='mine'} initialItem={navigation.item} focusRefreshments={navigation.section==='refreshments'}/></PageWrap>:<Locked user={user} loading={!authResolved} onLogin={()=>{setAuthTarget('volunteers');setAuthMode('login');setAuthOpen(true);}}/>)}
      {active==='children'&&(approved&&user?<PageWrap><SectionTitle eyebrow="CHILDREN & YOUTH" title="Children’s ministry" text="Private profiles, classes, attendance and safe pickup."/><ChildrenPage key={user.uid+'-'+navigation.key} initialTab={navigation.section||'classes'} user={user} profile={profile} classes={classes} members={members} classesError={classesError}/></PageWrap>:<Locked user={user} loading={!authResolved} onLogin={()=>{setAuthTarget('children');setAuthMode('login');setAuthOpen(true);}}/>)}
      {active === 'prayer'  && (approved||REGULAR_PUBLIC ? <PageWrap><SectionTitle eyebrow="PRAYER & CARE" title="Prayer requests" text="Pray for our church family and send a request to the appropriate care team."/>{approved&&user?<PrayerForm profile={profile} user={user}/>:<button className="btn btn-dark" onClick={()=>setAuthOpen(true)}>Sign in to submit a request</button>}<PrayerList key={navigation.key} data={prayerData} profile={profile} user={user} initialCategory={navigation.section==='care'?(careRole(profile)==='pastor'?'pastor':'counseling'):navigation.section==='regular'?'regular':'all'} autoScroll={['care','regular'].includes(navigation.section)}/></PageWrap> : <Locked user={user} loading={!authResolved} onLogin={() => {setAuthTarget(active);setAuthMode('login');setAuthOpen(true);}}/>)}
      {active === 'profile' && (user && profile ? <PageWrap><SectionTitle eyebrow="YOUR ACCOUNT" title="My profile" text="Keep your contact information up to date."/>{approved&&<AccountPhotoEditor user={user} profile={profile}/>} {approved&&features.celebrations&&<CelebrationEditor user={user} profile={profile}/>}<section className="admin-panel profile-panel"><ProfileEditor key={user.uid} profile={profile} loginEmail={user.email} own onSave={payload=>saveProfile(user.uid,payload)}/></section><PasswordEditor key={user.uid} user={user}/>{approved&&features.notifications&&<NotificationSettings device={notificationDevice} admin={admin}/>}</PageWrap> : <Locked user={user} loading={!authResolved} onLogin={()=>setAuthOpen(true)}/>)}
      {active === 'admin' && (staff ? <AdminPage featureSettings={featureSettings} featureReady={featureReady} go={go} focusItem={navigation.item} openLife={()=>go('life',{section:'manage'})} videoEnabled={videoEnabled} openFellowship={()=>go('fellowship',{section:'manage'})} focusSection={navigation.section} navigationKey={navigation.key} classes={classes} reportMembers={reportMembers} saveAccess={saveMemberAccess} changeStatus={changeMemberStatus} accountAction={accountAction} serverReady={accountReady} openChildren={()=>go('children')} now={now} scripture={scripture} saveScripture={async values=>{await setDoc(doc(db,'siteSettings','public'),{scripture:values},{merge:true});flash('Scripture settings updated.');}} content={content} saveContent={saveContent} pushReady={pushReady} prayerData={prayerData} actorProfile={profile} actorUser={user} openPrayers={()=>go('prayer')} updateCareRole={updateCareRole} adminResetPassword={adminResetPassword} calendarFocus={calendarAdminFocus} saveEvent={saveEvent} cancelEvent={cancelEvent} actorRole={profile.role} saveProfile={saveProfile} specialHours={features.calendar?specialHours:[]} changeSpecialHours={changeSpecialHours} saveAnnouncement={saveAnnouncement} deleteAnnouncement={deleteAnnouncement} currentUserId={user?.uid} churchInfo={churchInfo} saveChurchInfo={saveChurchInfo} members={members} events={events} announcements={archiveAnnouncements.length?archiveAnnouncements:announcements} approveMember={approveMember} updateMemberRole={updateMemberRole} createItem={createItem} saveGiving={saveGiving} giving={giving}/> : <Locked user={user} loading={!authResolved} onLogin={() => {setAuthTarget(active);setAuthMode('login');setAuthOpen(true);}}/>)}
    </>:<PageWrap><p>This feature is currently turned off.</p><button className="btn btn-dark" onClick={()=>go(approved?'dashboard':'home')}>Go back</button></PageWrap>}</main>
    <footer><div className="footer-inner"><div className="footer-brand"><span className="brand-mark"><Church size={21}/></span><div><b>Zephyr Baptist Church</b><small>Growing in faith. Serving our neighbors.</small></div></div><div className="footer-links"><button onClick={() => go('about')}>About</button>{features.calendar&&<button onClick={() => go('events')}>Events</button>}{features.giving&&<button onClick={() => go('giving')}>Giving</button>}</div><div className="footer-contact"><span>{churchInfo.address}</span><a href={`tel:${churchInfo.phone.replace(/[^+\d]/g, '')}`}>{churchInfo.phone}</a><a href={`mailto:${churchInfo.email}`}>{churchInfo.email}</a></div></div><div className="footer-credit"><p><span>" I-Lee "</span> Designed. <span>BG</span> Built</p><small>© {new Date().getFullYear()} Zephyr Baptist Church</small></div></footer>
    {approved&&<MobileMemberNav active={active} go={go} onMore={()=>{setMobileMenu(v=>!v);window.scrollTo({top:0,behavior:'smooth'});}}/>}
    {authOpen && <AuthModal mode={authMode} setMode={setAuthMode} onClose={() => {setAuthOpen(false);setAuthTarget(null);}} onLogin={login} onRegister={register} onGoogle={googleLogin} onReset={resetPassword} busy={authBusy}/>}
  </div></FeaturesContext.Provider>;
}
function isAdmin(p) { return p?.status === 'approved' && (p.role === 'admin' || p.role === 'owner'); }
function authError(e) { const map = { 'auth/email-already-in-use': 'That email address already has an account.', 'auth/invalid-credential': 'Email or password is incorrect.', 'auth/weak-password': 'Choose a password with at least 6 characters.', 'auth/popup-closed-by-user': 'The sign-in window was closed.' }; return map[e.code] || e.message || 'Something went wrong.'; }
function SectionTitle({ eyebrow, title, text }) { return <div className="section-title"><span>{eyebrow}</span><h2>{title}</h2>{text && <p>{text}</p>}</div>; }
export function Home({now,scripture,content,specialHours,churchInfo,events,announcements,go,openLogin,openVolunteers}) {
 const features=useFeatures(),upcoming=features.calendar?upcomingEvents(events,specialHours).filter(e=>!occurrenceEnded(e,now)&&!e.cancelled).slice(0,4):[];
 return <div className="public-home">
  <section className="hero home-hero"><div className="hero-content"><span className="eyebrow light">{content.heroEyebrow}</span><h1>{content.heroHeading}<br/><em>{content.heroAccent}</em></h1><p>{content.heroText}</p><div className="hero-actions"><button className="btn btn-light" onClick={()=>document.getElementById('home-service-times')?.scrollIntoView({behavior:'smooth'})}>Service times <ArrowRight size={17}/></button><button className="btn btn-outline-light" onClick={openLogin}>My Church</button></div></div><figure className="hero-photo"><img src="/images/zephyr-church.webp" alt="Zephyr Baptist Church’s historic red brick building and steeple" width="1000" height="1500" fetchPriority="high"/></figure></section>
  <section id="home-service-times" className="home-service-strip" aria-label="Church service times and location"><div><Clock/><span><b>Sunday worship</b><small>{churchInfo.sundayMorning}</small><small>Evening: {churchInfo.sundayEvening}</small></span></div><div><CalendarDays/><span><b>Wednesday gathering</b><small>{churchInfo.wednesday}</small></span></div><a href={directionsUrl(churchInfo.address)} target="_blank" rel="noreferrer"><MapPin/><span><b>Visit us</b><small>{churchInfo.address}</small></span><ArrowRight size={16}/></a></section>
  {features.calendar&&specialHours.length>0&&<section className="home-special"><SpecialHoursPublic entries={specialHours} now={now}/></section>}
  <section className="welcome-section"><div className="welcome-copy"><span className="eyebrow">WELCOME HOME</span><h2>{content.welcomeHeading}</h2><p>{content.welcomeText}</p><button className="text-link" onClick={()=>go('about')}>Get to know us <ArrowRight size={16}/></button></div><div className="visit-summary"><h3>Come worship with us</h3><ServiceHours info={churchInfo}/><a className="text-link" href={directionsUrl(churchInfo.address)} target="_blank" rel="noreferrer"><MapPin size={16}/> Get directions <ArrowRight size={16}/></a></div></section>
  {features.announcements&&<AnnouncementFeed announcements={announcements}/>}
  {(features.calendar||features.scripture)&&<section className="home-happening"><div className="split-heading"><SectionTitle eyebrow="FROM THE CHURCH" title="What's happening"/>{features.calendar&&<button className="text-link" onClick={()=>go('events')}>View calendar <ArrowRight size={16}/></button>}</div><div className={'happening-grid'+(!features.scripture?' no-verse':'')+(!features.calendar?' verse-only':'')}>{features.calendar&&<div className="featured-events">{upcoming.slice(0,2).map(ev=><article key={ev.key} className="featured-event">{ev.photos?.[0]?.src&&<img className="featured-event-photo" src={ev.photos[0].src} alt={ev.photos[0].alt||ev.title} loading="lazy"/>}<div className="featured-event-copy"><div className="event-date"><b>{Number(ev.date.slice(8))}</b><span>{new Date(ev.date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',timeZone:'UTC'})}</span></div><div><small>{ev.category||'Upcoming event'}</small><h3>{ev.title}</h3><p>{formatDate(ev.date)} · {eventTime(ev)}</p><button className="text-link" onClick={()=>go('events',ev)}>See details <ArrowRight size={15}/></button></div></div></article>)}{!upcoming.length&&<div className="empty-state"><CalendarDays/><b>Upcoming gatherings will appear here.</b><span>Check back for church events.</span></div>}</div>}{features.scripture&&<DailyScripture settings={scripture} now={now}/>}</div></section>}
  {features.volunteer&&<section className="join-band serve-band"><div><span className="eyebrow light">SERVE WITH US</span><h2>Find a place to make a difference.</h2></div><button className="btn btn-light" onClick={openVolunteers}>Volunteer opportunities <ArrowRight size={17}/></button></section>}
  {features.calendar&&upcoming.length>0&&<section className="events-preview home-event-list"><div className="split-heading"><SectionTitle eyebrow="CHURCH CALENDAR" title={content.eventHeading} text={content.eventText}/><button className="text-link" onClick={()=>go('events')}>All events <ArrowRight size={16}/></button></div>{upcoming.map(ev=><button className="home-event-row" key={ev.key} onClick={()=>go('events',ev)}><div className="event-date"><b>{Number(ev.date.slice(8))}</b><span>{new Date(ev.date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',timeZone:'UTC'})}</span></div><div><b>{ev.title}</b><small>{formatDate(ev.date)} · {eventTime(ev)}{ev.location?' · '+ev.location:''}</small></div><ArrowRight size={19}/></button>)}</section>}
  <section className="three-cards"><div className="info-card"><span className="card-icon"><Clock/></span><h3>{content.card1Title}</h3><p>{content.card1Text}</p><button onClick={()=>go('about')}>{content.card1Button} <ArrowRight size={15}/></button></div>{features.calendar&&<div className="info-card"><span className="card-icon"><CalendarDays/></span><h3>{content.card2Title}</h3><p>{content.card2Text}</p><button onClick={()=>go('events')}>{content.card2Button} <ArrowRight size={15}/></button></div>}{features.giving&&<div className="info-card"><span className="card-icon"><Heart/></span><h3>{content.card3Title}</h3><p>{content.card3Text}</p><button onClick={()=>go('giving')}>{content.card3Button} <ArrowRight size={15}/></button></div>}</section>
  <section className="home-visit"><div><span className="eyebrow light">VISIT US</span><h2>{content.joinHeading}<br/>{content.joinAccent}</h2><p>Zephyr, Texas</p></div><div className="home-visit-card"><span className="eyebrow">ZEPHYR BAPTIST CHURCH</span><h3>{churchInfo.address}</h3><a href={`tel:${churchInfo.phone.replace(/[^+\d]/g,'')}`}>{churchInfo.phone}</a><div className="editor-actions"><a className="btn btn-dark" href={directionsUrl(churchInfo.address)} target="_blank" rel="noreferrer">Get directions <ArrowRight size={17}/></a><InstallHelp/></div></div></section>
 </div>;
}
function InstallHelp(){
 const [prompt,setPrompt]=useState(()=>typeof window!=='undefined'?window.littlezbcInstallPrompt||null:null),[show,setShow]=useState(false);
 useEffect(()=>{const handler=e=>{e.preventDefault();window.littlezbcInstallPrompt=e;setPrompt(e);};window.addEventListener('beforeinstallprompt',handler);return()=>window.removeEventListener('beforeinstallprompt',handler);},[]);
 async function install(){if(!prompt){setShow(v=>!v);return;}try{await prompt.prompt();await prompt.userChoice;}finally{window.littlezbcInstallPrompt=null;setPrompt(null);}}
 return <div className="install-help"><button className="btn secondary-btn" onClick={install}>Add to home screen</button>{show&&<p className="muted">On iPhone, open in Safari, press Share, then Add to Home Screen. On Android, use the browser menu and choose Install app or Add to Home screen. Availability depends on your device and browser.</p>}</div>;
}
function About({now,content, specialHours, churchInfo }) { return <PageWrap><SectionTitle eyebrow="OUR CHURCH" title={content.aboutHeading} text={content.aboutText}/><div className="about-layout"><div className="about-quote">{content.quote}<small>{content.quoteReference}</small></div><div><h3>{content.inviteHeading}</h3><p>{content.inviteText}</p><p>{content.inviteText2}</p><div className="visit-details"><div><Clock/><div className="visit-hours-detail"><b>Worship gatherings</b><ServiceHours info={churchInfo}/><SpecialHoursPublic entries={specialHours} now={now}/></div></div><div><MapPin/><span><b>Find us</b><small>{churchInfo.address}</small></span></div><div><Phone/><span><b>Call the church</b><a href={`tel:${churchInfo.phone.replace(/[^+\d]/g, '')}`}>{churchInfo.phone}</a></span></div><div><Mail/><span><b>Email the church</b><a href={`mailto:${churchInfo.email}`}>{churchInfo.email}</a></span></div></div><a className="text-link" href={directionsUrl(churchInfo.address)} target="_blank" rel="noreferrer">Get directions <ArrowRight size={16}/></a></div></div></PageWrap>; }
function directionsUrl(address) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Zephyr Baptist Church, ' + address); }
function ServiceHours({ info }) {
  return <dl className="service-hours"><div><dt>Sunday morning</dt><dd>{info.sundayMorning}</dd></div><div><dt>Sunday evening</dt><dd>{info.sundayEvening}</dd></div><div><dt>Wednesday</dt><dd>{info.wednesday}</dd></div></dl>;
}
function ChurchInfoForm({ info, onSave }) {
  const [draft, setDraft] = useState(info);
  useEffect(() => { setDraft(info); }, [info]);
  const fields = [['address','Street address','text'],['phone','Phone','tel'],['email','Email','email'],['sundayMorning','Sunday morning','text'],['sundayEvening','Sunday evening','text'],['wednesday','Wednesday','text']];
  return <details className="admin-panel collapsible-panel"><summary><span className="panel-heading"><Church size={19}/> Church information &amp; hours</span><span className="panel-summary">Contact &amp; regular hours</span></summary><div className="panel-body"><form className="stack-form" onSubmit={onSave}>{fields.map(([key,label,type]) => <label key={key}>{label}<input required name={key} type={type} value={draft[key]} onChange={e => setDraft(old => ({...old,[key]:e.target.value}))}/></label>)}<button className="btn btn-dark">Save church information</button></form></div></details>;
}
function PageWrap({ children }) { return <div className="page-wrap">{children}</div>; }
function GivingPage({content, giving }) { const links = [{ name:'Zelle', url:giving.zelle, note:'Give using Zelle through your banking app.' },{ name:'PayPal', url:giving.paypal, note:'Give securely through PayPal.' },{ name:'Online giving', url:giving.stripe, note:'Use the church online giving link.' }]; return <PageWrap><SectionTitle eyebrow="GENEROSITY" title={content.givingHeading} text={content.givingText}/><div className="giving-intro"><Heart size={35}/><p>{content.givingIntro}</p></div><div className="giving-grid">{links.map(l => <div className="giving-card" key={l.name}><span className="card-icon"><Heart/></span><h3>{l.name}</h3><p>{l.note}</p>{l.url ? <a className="btn btn-dark" href={l.url} target="_blank" rel="noreferrer">Give with {l.name} <ArrowRight size={16}/></a> : <span className="not-configured">Link will be provided by the church.</span>}</div>)}</div><p className="fine-print">Never send cash, card details, passwords, or banking credentials through this website. Use only the official giving links provided by the church.</p></PageWrap>; }
function Locked({onLogin,user,loading}) { return <PageWrap><div className="locked"><ShieldCheck size={42}/><h2>Members area</h2><p>This area is available to church members whose accounts have been approved by an administrator.</p>{loading?<p>Restoring your session…</p>:user?<p>Your account is signed in. If you are awaiting approval, please ask a church administrator.</p>:<button className="btn btn-dark" onClick={onLogin}>Sign in or request access</button>}</div></PageWrap>; }
function AdminPage({featureSettings,featureReady,go,focusItem,openLife,videoEnabled,openFellowship,focusSection,navigationKey,classes,reportMembers,saveAccess,changeStatus,accountAction,serverReady,openChildren,now,scripture,saveScripture,content,saveContent,pushReady,prayerData,actorProfile,actorUser,openPrayers,adminResetPassword,calendarFocus,saveEvent,cancelEvent,saveProfile,churchInfo,saveChurchInfo,specialHours,changeSpecialHours,members,events,announcements,approveMember,currentUserId,saveAnnouncement,deleteAnnouncement,saveGiving,giving}){
 const [editAnnouncement,setEditAnnouncement]=useState(null);
 useEffect(()=>{if(!focusSection)return;const labels={features:'Feature management',members:'Members & approvals',announcements:'Announcements',calendar:'Church calendar',volunteers:'Volunteer management',specialHours:'Special events & hours',churchInfo:'Church information & hours',scripture:'Daily scripture',content:'Website wording',giving:'Giving links',notifications:'Push notifications',helpModerate:'Helping Hands & Give & Share'};const label=labels[focusSection];if(!label)return;const target=[...document.querySelectorAll('main details > summary')].find(e=>e.textContent.trim().includes(label));if(target){target.parentElement.open=true;requestAnimationFrame(()=>target.scrollIntoView({block:'start',behavior:'smooth'}));}},[focusSection,navigationKey]);
 const features=useFeatures(),admin=isFullAdmin(actorProfile),can=key=>hasPermission(actorProfile,key)&&(!permissionModule(key)||features[permissionModule(key)])&&(key!=='engagement'||pageEnabled('life',features));
 const pending=members.filter(m=>m.status==='pending'),directory=memberDirectoryAccess(actorProfile);
 const canArchive=['calendar','specialHours','volunteer','announcements'].some(can);
 return <PageWrap><SectionTitle eyebrow={admin?'ADMINISTRATION':'CHURCH STAFF'} title="Church dashboard" text="Manage the areas you have been assigned."/>
 {admin&&<FeatureManager settings={featureSettings} ready={featureReady}/>}
 {directory&&<div className="admin-stats"><div><b>{members.filter(m=>m.status!=='deleted').length}</b><span>Member accounts</span></div><div><b>{pending.length}</b><span>Awaiting approval</span></div><div><b>{upcomingEvents(events,specialHours).length}</b><span>Upcoming dates (1 year)</span></div></div>}
 <AdminOverview user={actorUser} profile={actorProfile} events={events} specialHours={features.calendar?specialHours:[]} now={now} members={reportMembers} go={go}/>
 {directory&&<MemberManager actorProfile={actorProfile} resetPassword={adminResetPassword} saveProfile={saveProfile} members={members} approveMember={approveMember} currentUserId={currentUserId} saveAccess={saveAccess} changeStatus={changeStatus} accountAction={accountAction} serverReady={serverReady} classes={classes}/>}
 {features.children&&<details className="admin-panel collapsible-panel"><summary><span className="panel-heading"><Users size={19}/> Children’s ministry</span><span className="panel-summary">Classes &amp; private records</span></summary><div className="panel-body"><p className="muted">Access assigned classes and linked children according to your permissions.</p><button className="btn btn-dark" onClick={openChildren}>Open children’s ministry</button></div></details>}
 {features.prayer&&(can('prayerModerate')||['pastor','counselor'].includes(careRole(actorProfile)))&&<details className="admin-panel collapsible-panel"><summary><span className="panel-heading"><Heart size={19}/> Prayer requests</span><span className="panel-summary">{prayerData.rows.filter(r=>r.status!=='archived').length} available</span></summary><div className="panel-body"><PrayerList compact data={prayerData} profile={actorProfile} user={actorUser} onOpen={openPrayers}/></div></details>}
 {can('content')&&<ContentEditor content={content} onSave={saveContent}/>}
 {can('engagement')&&<details className="admin-panel collapsible-panel"><summary><span className="panel-heading"><Heart size={19}/> Church Life</span><span className="panel-summary">Enabled member activities</span></summary><div className="panel-body"><div className="editor-actions"><button className="btn btn-dark" onClick={openLife}>Manage Church Life</button>{features.trivia&&<button className="btn secondary-btn" onClick={()=>go('life',{section:'manage-trivia'})}>Manage Bible trivia</button>}</div></div></details>}
 {can('fellowship')&&<details className="admin-panel collapsible-panel"><summary><span className="panel-heading"><Users size={19}/> Fellowship meals &amp; potlucks</span></summary><div className="panel-body"><button className="btn btn-dark" onClick={openFellowship}>Manage fellowship meals</button></div></details>}
 {can('volunteer')&&<VolunteerAdmin focusId={focusItem} now={now} profile={actorProfile} user={actorUser} members={reportMembers}/>}
 {can('helpModerate')&&<HelpBoardAdmin now={now} user={actorUser} pushReady={pushReady}/>}
 {can('notifications')&&<NotificationAdmin ready={pushReady} user={actorUser}/>}
 {can('churchInfo')&&<ChurchInfoForm info={churchInfo} onSave={saveChurchInfo}/>}
 {can('specialHours')&&<details className="admin-panel collapsible-panel"><summary><span className="panel-heading"><CalendarDays size={19}/> Special events &amp; hours</span><span className="panel-summary">One-time openings</span></summary><div className="panel-body"><SpecialHoursEditor videoEnabled={videoEnabled} now={now} pushReady={pushReady} entries={specialHours} onChange={changeSpecialHours}/></div></details>}
 {can('scripture')&&<ScriptureAdmin settings={scripture} onSave={saveScripture}/>}
 {can('calendar')&&<EventManager now={now} members={reportMembers} pushReady={pushReady} events={events} churchInfo={churchInfo} focus={calendarFocus} onSave={saveEvent} onCancel={cancelEvent}/>}
 {can('announcements')&&<AnnouncementEditor videoEnabled={videoEnabled} now={now} editRequest={editAnnouncement} pushReady={pushReady} announcements={announcements} onSave={saveAnnouncement} onDelete={deleteAnnouncement}/>}
 {canArchive&&<Archives events={events} specialHours={features.calendar?specialHours:[]} announcements={announcements} members={reportMembers} user={actorUser} profile={actorProfile} now={now} onRestore={cancelEvent} onRemoveHours={entry=>changeSpecialHours({kind:'remove',entry})} onDeleteAnnouncement={deleteAnnouncement} onEditAnnouncement={id=>setEditAnnouncement({id})}/>}
 {can('giving')&&<details className="admin-panel collapsible-panel"><summary><span className="panel-heading"><Heart size={19}/> Giving links</span><span className="panel-summary">Zelle, PayPal, online giving</span></summary><div className="panel-body"><form className="stack-form" onSubmit={saveGiving}><label>Zelle link or instructions<input name="zelle" defaultValue={giving.zelle}/></label><label>PayPal URL<input name="paypal" defaultValue={giving.paypal}/></label><label>Stripe / online giving URL<input name="stripe" defaultValue={giving.stripe}/></label><button className="btn btn-dark">Save giving links</button></form></div></details>}
 <p className="security-note"><ShieldCheck size={17}/> Permissions are assigned by administrators and enforced by Firestore. Never share private member or child information publicly.</p></PageWrap>;
}

if(typeof window!=='undefined'){window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();window.littlezbcInstallPrompt=e;});
createRoot(document.getElementById('root')).render(<App/>);}
