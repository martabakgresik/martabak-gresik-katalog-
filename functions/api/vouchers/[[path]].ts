import { handleVoucherApi } from '../../../server/vouchers';

export const onRequest = async (context: any) => {
  const { request, env, params } = context;
  const raw = params?.path;
  const segments: string[] = Array.isArray(raw) ? raw : typeof raw === 'string' && raw ? raw.split('/') : [];
  return handleVoucherApi(request, env, segments);
};
