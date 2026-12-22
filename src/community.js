// All read markers are local to this member/browser, not public Firestore data.
export function commentStamp(comment){
 const t=comment?.createdAt;
 if(!t||!Number.isFinite(t.seconds))return 0;
 return t.seconds*1e6+Math.floor((t.nanoseconds||0)/1000);
}
export function unreadComments(comments,uid,seen=0){
 return comments.filter(c=>c.createdBy!==uid&&commentStamp(c)>seen);
}
export function latestCommentStamp(comments){
 return comments.reduce((max,c)=>Math.max(max,commentStamp(c)),0);
}
export function reactionCounts(rows){
 return Object.fromEntries(['like','love','praying'].map(k=>[k,rows.filter(r=>r.kind===k).length]));
}
export function activityNotification(post,actorUid,kind,activityId,dueAt){
 if(typeof post?.createdBy!=='string'||!post.createdBy||post.createdBy===actorUid||!['reaction','comment'].includes(kind))return null;
 return {uid:post.createdBy,actorUid,postId:post.id,kind,activityId,dueAt};
}
