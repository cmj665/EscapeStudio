import {afterEach,expect,it,vi} from 'vitest';
import {createProject} from '../domain/projects';
import {useHistory} from '../store/useHistory';
import {useWorkspace} from '../store/useWorkspace';
afterEach(()=>{vi.clearAllTimers();vi.useRealTimers()});
it('撤销、重做以及新编辑清空重做分支',()=>{vi.useFakeTimers();const p=createProject();useWorkspace.setState({projects:[p],ready:true,status:'已保存到本机'});useHistory.setState({projectId:undefined,past:[],future:[]});const h=useHistory.getState();h.commit(p.id,x=>({...x,name:'第一版'}));h.commit(p.id,x=>({...x,name:'第二版'}));h.undo(p.id);expect(useWorkspace.getState().projects[0].name).toBe('第一版');h.redo(p.id);expect(useWorkspace.getState().projects[0].name).toBe('第二版');h.undo(p.id);h.commit(p.id,x=>({...x,name:'第三版'}));expect(useHistory.getState().canRedo(p.id)).toBe(false);expect(useWorkspace.getState().projects[0].name).toBe('第三版');});
