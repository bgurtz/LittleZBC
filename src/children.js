import {validDate} from './schedule.js';
export const EMPTY_CHILD={firstName:'',lastName:'',birthDate:'',classId:'',guardianUids:[],emergencyName:'',emergencyPhone:'',pickupNames:'',allergyNotes:'',dietaryNotes:'',active:true};
export const STATUS_LABELS={present:'Present',absent:'Absent',checked_in:'Checked in',checked_out:'Checked out'};
const clean=(value,max)=>String(value??'').trim().slice(0,max);
export function childPayload(input){
 const firstName=clean(input.firstName,75),lastName=clean(input.lastName,75),birthDate=String(input.birthDate||'');
 if(!firstName||!lastName)throw Error('Enter the child’s first and last name.');
 if(birthDate&&!validDate(birthDate))throw Error('Choose a valid date of birth.');
 const guardianUids=[...new Set(input.guardianUids||[])].filter(v=>typeof v==='string'&&v.length>0&&v.length<=128);
 if(guardianUids.length>4)throw Error('Choose up to four guardian accounts.');
 return {firstName,lastName,birthDate,classId:clean(input.classId,128),guardianUids,emergencyName:clean(input.emergencyName,100),emergencyPhone:clean(input.emergencyPhone,40),pickupNames:clean(input.pickupNames,400),allergyNotes:clean(input.allergyNotes,500),dietaryNotes:clean(input.dietaryNotes,400),active:input.active!==false};
}
export function childName(c){return [c?.firstName,c?.lastName].filter(Boolean).join(' ');}
export function attendanceTransition(old,action,pickupName=''){
 if(!['present','absent','checked_in','checked_out'].includes(action))throw Error('Unknown attendance action.');
 if(['present','absent'].includes(action)&&(!old||['present','absent'].includes(old.status)))return {status:action,checkedInAt:null,checkedOutAt:null,pickupName:''};
 if(action==='checked_in'&&(!old||['present','absent'].includes(old.status)))return {status:action,checkedInAt:'server',checkedOutAt:null,pickupName:''};
 if(action==='checked_out'&&old?.status==='checked_in'&&pickupName.trim())return {status:action,checkedInAt:old.checkedInAt,checkedOutAt:'server',pickupName:clean(pickupName,100)};
 throw Error('This attendance transition is not available. Check the current status and verified pickup name.');
}
