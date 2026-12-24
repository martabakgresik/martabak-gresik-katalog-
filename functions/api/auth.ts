import { createAdminToken, getTokenSecret } from '../../server/adminToken';

export const onRequestPost = async (context) => {
  const { request, env } = context;
  
  try {
    const body = await request.json();
    const { adminPassword } = body;
    const validPassword = env.ADMIN_PASSWORD || "admin123";
    
    if (adminPassword === validPassword) {
      // Token bertanda-tangan untuk endpoint admin yang sensitif (voucher, verifikasi pembayaran).
      const secret = getTokenSecret(env);
      const token = secret ? await createAdminToken(secret) : null;
      return new Response(JSON.stringify({ success: true, token }), { 
        status: 200, 
        headers: { 'Content-Type': 'application/json' } 
      });
    } else {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { 
        status: 401, 
        headers: { 'Content-Type': 'application/json' } 
      });
    }
  } catch (error) {
    return new Response(JSON.stringify({ error: 'Invalid request' }), { 
      status: 400, 
      headers: { 'Content-Type': 'application/json' } 
    });
  }
};
