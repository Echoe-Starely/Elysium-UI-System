export function media(matches){const listeners=new Set();return{matches,addEventListener:(_,fn)=>listeners.add(fn),removeEventListener:(_,fn)=>listeners.delete(fn),change(value){this.matches=value;for(const fn of [...listeners])fn();},get listeners(){return listeners.size;}};}
export function scope(preference=media(false)){
  const styles=new Map(),attrs=new Map();
  return {style:{setProperty:(name,value,priority='')=>styles.set(name,{value,priority}),getPropertyValue:name=>styles.get(name)?.value??'',getPropertyPriority:name=>styles.get(name)?.priority??'',removeProperty:name=>styles.delete(name)},ownerDocument:{defaultView:{matchMedia:()=>preference}},setAttribute:(name,value)=>attrs.set(name,value),getAttribute:name=>attrs.get(name)??null,removeAttribute:name=>attrs.delete(name)};
}
export function configuration(owner){return{mode:'system',variables:{'--host-spacing':owner+'-spacing'},light:{'--host-surface':owner+'-light'},dark:{'--host-surface':owner+'-dark'},required:['--host-spacing','--host-surface']};}
