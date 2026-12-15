import { settingsChanges } from './settingsChanges';
import { movieListsKey, readMovieLists } from './movieLists';
import { screeningRemindersKey } from './screeningReminders';
import { viewingDiaryKey } from './accountStorage';

const film = {id:'one',title:'One',posterPath:''};
const large = {[viewingDiaryKey]:JSON.stringify([{id:'entry',review:'x'.repeat(290000)}])};
const owner = {userId:'alice',revision:7};

test('hide and restore only send the selected film, even with a large account', () => {
  const lists = readMovieLists({});
  lists[0].films.push({...film,id:'other',overview:'x'.repeat(100000)});
  const before = {...large,[movieListsKey]:JSON.stringify(lists)};
  lists[2].films.push(film);
  const after = {...large,[movieListsKey]:JSON.stringify(lists)};
  const change = settingsChanges(before, after, 'alice', 7);
  expect(change).toEqual({path:'/settings/hidden-films',method:'POST',body:{...owner,id:'one',hidden:true,film,index:0}});
  expect(JSON.stringify(change).length).toBeLessThan(250);
  expect(settingsChanges(after,before,'alice',8)?.body).toEqual({...owner,revision:8,id:'one',hidden:false});
});

test('hiding from notifications sends no existing subscriptions or hidden films', () => {
  const reminders = {lookAheadDays:7,filmIds:['another'],listIds:['club'],hiddenFilms:{old:'Older film'}};
  const before = {...large,[screeningRemindersKey]:JSON.stringify(reminders)};
  const after = {...large,[screeningRemindersKey]:JSON.stringify({...reminders,hiddenFilms:{old:'Older film',one:'One'}})};
  expect(settingsChanges(before,after,'alice',7)).toEqual({
    path:'/notifications/hidden-films',method:'POST',body:{...owner,id:'one',title:'One',hidden:true}
  });
  expect(settingsChanges(after,before,'alice',8)?.body).toEqual({...owner,revision:8,id:'one',hidden:false,title:null});
});

test('moving a watched film to Hidden sends both membership changes together', () => {
  const lists = readMovieLists({});
  lists[1].films.push(film);
  const before = {...large,[movieListsKey]:JSON.stringify(lists)};
  lists[1].films.pop();
  lists[2].films.push(film);
  const after = {...large,[movieListsKey]:JSON.stringify(lists)};
  expect(settingsChanges(before,after,'alice',7)).toEqual({path:'/settings',method:'PATCH',body:{
    ...owner, films:[{listId:'watched',id:'one'}, {listId:'hidden',id:'one',index:0,item:film}]
  }});
});

test('dating a film sends one atomic change without other diary entries or list contents', () => {
  const lists = readMovieLists({});
  lists[1].films.push(film);
  const before = {...large,[movieListsKey]:JSON.stringify(lists)};
  lists[1].films.pop();
  const entry = {id:'new',title:'One'};
  const after = {[viewingDiaryKey]:JSON.stringify([entry,...JSON.parse(large[viewingDiaryKey])]),[movieListsKey]:JSON.stringify(lists)};
  expect(settingsChanges(before,after,'alice',7)).toEqual({path:'/settings',method:'PATCH',body:{
    ...owner, films:[{listId:'watched',id:'one'}], collections:{[viewingDiaryKey]:[{id:'new',index:0,item:entry}]}
  }});
});
