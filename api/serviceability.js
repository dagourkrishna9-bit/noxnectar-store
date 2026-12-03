export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const { pincode } = req.query;
  if (!pincode || !/^\d{6}$/.test(String(pincode))) {
    return res.status(400).json({ error: 'Valid 6-digit pincode required' });
  }

  try {
    // 1. Shiprocket Auth Token
    const authRes = await fetch('https://apiv2.shiprocket.in/v1/external/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: process.env.SHIPROCKET_EMAIL || 'Mr.kd.dagour@gmail.com',
        password: process.env.SHIPROCKET_PASSWORD
      })
    });

    const authData = await authRes.json();
    if (!authData.token) {
      return res.status(401).json({ error: 'Shiprocket auth failed' });
    }

    // 2. Check Serviceability from Satna (485001) to Customer Pincode
    const url = `https://apiv2.shiprocket.in/v1/external/courier/serviceability/?pickup_postcode=485001&delivery_postcode=${pincode}&cod=1&weight=0.35`;
    const srvRes = await fetch(url, {
      headers: { 'Authorization': `Bearer ${authData.token}` }
    });

    const srvData = await srvRes.json();
    const couriers = srvData?.data?.available_courier_companies || [];

    if (!couriers.length) {
      return res.status(200).json({ serviceable: false });
    }

    // Sabse fast courier ka estimated delivery time nikalen
    const fastest = couriers.reduce((best, curr) => {
      const currDays = Number(curr.estimated_delivery_days) || 99;
      const bestDays = Number(best.estimated_delivery_days) || 99;
      return currDays < bestDays ? curr : best;
    }, couriers[0]);

    return res.status(200).json({
      serviceable: true,
      etd: fastest.etd || '',
      days: fastest.estimated_delivery_days || '',
      courier: fastest.courier_name || '',
      city: srvData?.data?.delivery_city || '',
      state: srvData?.data?.delivery_state || ''
    });

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
