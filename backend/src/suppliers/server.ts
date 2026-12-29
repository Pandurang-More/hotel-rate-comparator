import { SUPPLIERS_PORT } from '../shared/config';
import { createSuppliersApp } from './app';

createSuppliersApp().listen(SUPPLIERS_PORT, () => {
  console.log(`Mock suppliers running on http://localhost:${SUPPLIERS_PORT}`);
});
