# Turing Toll middleware

```js
const express = require('express');
const turingToll = require('./middleware/turing-toll');
const app = express();
app.use('/paid', turingToll({ pubkey: process.env.TURING_TOLL_PUBLIC_KEY }));
app.get('/paid/report', (req, res) => res.json({ tier: req.turingToll.tier }));
app.listen(3000);
```

`pubkey` may be a Node.js Ed25519 `KeyObject` or a PEM public key. The middleware validates both the signature and expiry locally.
