import {churchToday} from './schedule.js';
export const VERSES=[
 ['Psalm 118:24','This is the day which the LORD hath made; we will rejoice and be glad in it.'],
 ['Philippians 4:13','I can do all things through Christ which strengtheneth me.'],
 ['Psalm 46:10','Be still, and know that I am God.'],
 ['Psalm 23:1','The LORD is my shepherd; I shall not want.'],
 ['1 Thessalonians 5:16–18','Rejoice evermore. Pray without ceasing. In every thing give thanks: for this is the will of God in Christ Jesus concerning you.'],
 ['Proverbs 3:5','Trust in the LORD with all thine heart; and lean not unto thine own understanding.'],
 ['Matthew 5:16','Let your light so shine before men, that they may see your good works, and glorify your Father which is in heaven.'],
 ['Romans 12:12','Rejoicing in hope; patient in tribulation; continuing instant in prayer;'],
 ['Psalm 119:105','Thy word is a lamp unto my feet, and a light unto my path.'],
 ['John 14:27','Peace I leave with you, my peace I give unto you: not as the world giveth, give I unto you. Let not your heart be troubled, neither let it be afraid.'],
 ['1 Corinthians 16:14','Let all your things be done with charity.'],
 ['Psalm 34:8','O taste and see that the LORD is good: blessed is the man that trusteth in him.'],
 ['Hebrews 13:8','Jesus Christ the same yesterday, and to day, and for ever.'],
 ['Micah 6:8','He hath shewed thee, O man, what is good; and what doth the LORD require of thee, but to do justly, and to love mercy, and to walk humbly with thy God?'],
 ['Psalm 121:2','My help cometh from the LORD, which made heaven and earth.'],
 ['Ephesians 4:32','And be ye kind one to another, tenderhearted, forgiving one another, even as God for Christ’s sake hath forgiven you.'],
 ['Galatians 6:9','And let us not be weary in well doing: for in due season we shall reap, if we faint not.'],
 ['Psalm 100:2','Serve the LORD with gladness: come before his presence with singing.'],
 ['Colossians 3:23','And whatsoever ye do, do it heartily, as to the Lord, and not unto men;'],
 ['1 John 4:19','We love him, because he first loved us.'],
 ['Psalm 56:3','What time I am afraid, I will trust in thee.'],
 ['Matthew 11:28','Come unto me, all ye that labour and are heavy laden, and I will give you rest.'],
 ['Psalm 27:1','The LORD is my light and my salvation; whom shall I fear? the LORD is the strength of my life; of whom shall I be afraid?'],
 ['1 Peter 5:7','Casting all your care upon him; for he careth for you.'],
 ['Psalm 37:4','Delight thyself also in the LORD; and he shall give thee the desires of thine heart.'],
 ['Romans 8:31','If God be for us, who can be against us?'],
 ['John 15:12','This is my commandment, That ye love one another, as I have loved you.'],
 ['Psalm 133:1','Behold, how good and how pleasant it is for brethren to dwell together in unity!'],
 ['James 1:17','Every good gift and every perfect gift is from above.'],
 ['Psalm 150:6','Let every thing that hath breath praise the LORD. Praise ye the LORD.'],
 ['2 Corinthians 5:7','For we walk by faith, not by sight:'],
 ['Psalm 136:1','O give thanks unto the LORD; for he is good: for his mercy endureth for ever.']
];
export const DEFAULT_SCRIPTURE={enabled:true,frequency:'daily',mode:'automatic',text:'',reference:''};
export function scriptureAt(settings={},now=new Date()){
 const s={...DEFAULT_SCRIPTURE,...settings};if(!s.enabled)return null;
 if(s.mode==='custom'&&s.text?.trim()&&s.reference?.trim())return {text:s.text.trim(),reference:s.reference.trim(),custom:true};
 const day=Math.floor(Date.parse(churchToday(now)+'T00:00:00Z')/86400000);
 const hour=Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',hour:'numeric',hourCycle:'h23'}).format(now));
 const index=((s.frequency==='twice'?day*2+Number(hour>=12):day)%VERSES.length+VERSES.length)%VERSES.length;
 const [reference,text]=VERSES[index];return {reference,text,custom:false};
}
