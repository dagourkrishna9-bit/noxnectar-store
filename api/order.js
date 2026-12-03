 export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const {
      orderId,
      name,
      phone,
      email,
      address,
      city,
      pincode,
      state,
      items,
      amount,
      paymentMode
    } = req.body;

    // 1. Shiprocket Auth Token generate karein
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
      console.error('Shiprocket Auth Failed:', authData);
      return res.status(401).json({ error: 'Shiprocket authentication failed', details: authData });
    }

    // 2. Order items ko Shiprocket format me convert karein
    const orderItems = Array.isArray(items) && items.length > 0
      ? items.map((item, idx) => ({
          name: `${item.name} (${item.size || '100 ml'})`,
          sku: `NOX-${idx + 1}-${(item.name || 'ITEM').replace(/\s+/g, '').toUpperCase().slice(0, 8)}`,
          units: Number(item.qty) || 1,
          selling_price: Number(item.price) || 0
        }))
      : [{
          name: 'NOXNECTAR Perfume',
          sku: 'NOX-01',
          units: 1,
          selling_price: Number(amount) || 0
        }];

    // IST Date format (YYYY-MM-DD HH:MM)
    const istNow = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    const orderDate = istNow.toISOString().slice(0, 16).replace('T', ' ');

    const isCod = (paymentMode || '').toLowerCase().includes('cod');

    // 3. Shiprocket Custom Order Payload
    const shiprocketPayload = {
      order_id: orderId,
      order_date: orderDate,
      pickup_location: process.env.SHIPROCKET_PICKUP || 'Rajendra nagar gali number 15',
      billing_customer_name: name || 'Customer',
      billing_last_name: '',
      billing_address: address || '',
      billing_city: city || '',
      billing_pincode: String(pincode || ''),
      billing_state: state || '',
      billing_country: 'India',
      billing_email: email || 'customer@noxnectar.in',
      billing_phone: String(phone || '').replace(/\D/g, '').slice(-10),
      shipping_is_billing: true,
      order_items: orderItems,
      payment_method: isCod ? 'COD' : 'Prepaid',
      sub_total: Number(amount) || 0,
      length: 12,
      breadth: 8,
      height: 6,
      weight: 0.35
    };

    const orderRes = await fetch('https://apiv2.shiprocket.in/v1/external/orders/create/adhoc', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authData.token}`
      },
      body: JSON.stringify(shiprocketPayload)
    });

    const orderResult = await orderRes.json();

    if (!orderRes.ok) {
      console.error('Shiprocket Order Creation Failed:', orderResult);
      return res.status(400).json({ error: 'Shiprocket order failed', details: orderResult });
    }

    return res.status(200).json({
      success: true,
      shiprocket_order_id: orderResult.order_id,
      shipment_id: orderResult.shipment_id
    });

  } catch (err) {
    console.error('Server Error:', err);
    return res.status(500).json({ error: err.message });
  }
}
