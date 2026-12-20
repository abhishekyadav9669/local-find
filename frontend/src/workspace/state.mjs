export function leaveState(guards){
  const values=[...guards];
  if(values.some(value=>value.busy))return 'busy';
  return values.some(value=>value.dirty)?'dirty':'clear';
}
