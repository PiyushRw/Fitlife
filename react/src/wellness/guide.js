import ApiService from '../utils/api';
export async function askGuide(question,options,signal) {
  const now=new Date();
  const day=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
  const {data}=await ApiService.makeRequest('/api/v1/guide',{method:'POST',body:{question,day,...options},signal});
  if (!data?.advice?.answer) throw new Error('Guide unavailable');
  return data.advice;
}
