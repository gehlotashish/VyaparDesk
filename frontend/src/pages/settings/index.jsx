import { useState } from 'react';
import {
  Building2,
  FileText,
  RotateCcw,
  Save,
  Sliders,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { getAppSettings } from '../../data/demoData';
import { extractApiError } from '../../services/api';
import { settingsApi, syncWorkspaceFromBackend } from '../../services/vyaparApi';

const Settings = () => {
  const { success, info, error } = useToast();
  const [form, setForm] = useState(() => getAppSettings());
  const [activeSection, setActiveSection] = useState('profile');

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const updated = await settingsApi.save(form);
      await syncWorkspaceFromBackend();
      setForm({ ...getAppSettings(), ...updated });
      success('Settings saved to MongoDB');
    } catch (err) {
      error(extractApiError(err, 'Failed to save settings'));
    }
  };

  const handleResetDemo = async () => {
    try {
      await settingsApi.resetDemo();
      await syncWorkspaceFromBackend();
      setForm(getAppSettings());
      info('Sample business data has been reset in MongoDB');
    } catch (err) {
      error(extractApiError(err, 'Failed to reset demo data'));
    }
  };

  return (
    <div className="vd-page">
      <div className="vd-page-header">
        <div className="vd-page-title-block">
          <h1>Settings &amp; Preferences</h1>
          <p>Configure your business profile, invoice numbering, and alerts</p>
        </div>
        <div className="vd-page-actions">
          <button type="button" className="vd-btn vd-btn-outline" onClick={handleResetDemo}>
            <RotateCcw size={15} /> Reset Demo Data
          </button>
          <button type="submit" form="settings-form" className="vd-btn vd-btn-primary">
            <Save size={15} /> Save Settings
          </button>
        </div>
      </div>

      <div className="vd-tabs">
        <button
          type="button"
          className={`vd-tab ${activeSection === 'profile' ? 'active' : ''}`}
          onClick={() => setActiveSection('profile')}
        >
          <Building2 size={15} /> Business Profile
        </button>
        <button
          type="button"
          className={`vd-tab ${activeSection === 'invoice' ? 'active' : ''}`}
          onClick={() => setActiveSection('invoice')}
        >
          <FileText size={15} /> Invoice Preferences
        </button>
        <button
          type="button"
          className={`vd-tab ${activeSection === 'general' ? 'active' : ''}`}
          onClick={() => setActiveSection('general')}
        >
          <Sliders size={15} /> General Preferences
        </button>
      </div>

      <form id="settings-form" className="vd-surface-card" onSubmit={handleSave}>
        {activeSection === 'profile' && (
          <>
            <div className="vd-card-head">
              <div>
                <h2>Business Profile &amp; Contact Information</h2>
                <p>Shown on printed invoices, reports, and your sidebar profile card</p>
              </div>
            </div>
            <div className="vd-form-grid">
              <div className="vd-field">
                <label htmlFor="st-owner">Owner Name</label>
                <input
                  id="st-owner"
                  className="vd-input"
                  value={form.ownerName}
                  onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                />
              </div>
              <div className="vd-field">
                <label htmlFor="st-biz">Business / Store Name</label>
                <input
                  id="st-biz"
                  className="vd-input"
                  value={form.businessName}
                  onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                />
              </div>
              <div className="vd-field">
                <label htmlFor="st-phone">Phone Number</label>
                <input
                  id="st-phone"
                  className="vd-input"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div className="vd-field">
                <label htmlFor="st-email">Business Email</label>
                <input
                  id="st-email"
                  type="email"
                  className="vd-input"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="vd-field">
                <label htmlFor="st-state">Home State (Place of Supply)</label>
                <input
                  id="st-state"
                  className="vd-input"
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                />
              </div>
              <div className="vd-field">
                <label htmlFor="st-addr">Registered Address</label>
                <input
                  id="st-addr"
                  className="vd-input"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>
            </div>
          </>
        )}

        {activeSection === 'invoice' && (
          <>
            <div className="vd-card-head">
              <div>
                <h2>Invoice &amp; Receipt Preferences</h2>
                <p>Customize invoice prefixes, serial numbering, and printed footer notes</p>
              </div>
            </div>
            <div className="vd-form-grid">
              <div className="vd-field">
                <label htmlFor="st-prefix">Invoice Prefix</label>
                <input
                  id="st-prefix"
                  className="vd-input"
                  value={form.invoicePrefix}
                  onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })}
                />
              </div>
              <div className="vd-field">
                <label htmlFor="st-next">Next Invoice Number</label>
                <input
                  id="st-next"
                  type="number"
                  min="1"
                  className="vd-input"
                  value={form.nextInvoiceNumber}
                  onChange={(e) =>
                    setForm({ ...form, nextInvoiceNumber: Number(e.target.value) || 1 })
                  }
                />
              </div>
              <div className="vd-field full">
                <label htmlFor="st-upi">Merchant UPI ID (for Dynamic Bill QR Code)</label>
                <input
                  id="st-upi"
                  className="vd-input"
                  placeholder="e.g. 9876543210@ybl or store@okaxis"
                  value={form.upiId || ''}
                  onChange={(e) => setForm({ ...form, upiId: e.target.value.trim() })}
                />
              </div>
              <div className="vd-field full">
                <label htmlFor="st-footer">Invoice Footer / Terms</label>
                <textarea
                  id="st-footer"
                  className="vd-textarea"
                  value={form.invoiceFooter}
                  onChange={(e) => setForm({ ...form, invoiceFooter: e.target.value })}
                />
              </div>
            </div>
          </>
        )}

        {activeSection === 'general' && (
          <>
            <div className="vd-card-head">
              <div>
                <h2>General Application Preferences</h2>
                <p>Alerts, display currency, and workspace behavior</p>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="vd-switch-row">
                <div className="vd-switch-copy">
                  <strong>Enable Low Stock Badge &amp; Business Alerts</strong>
                  <span>Highlights low and out-of-stock SKUs in the sidebar and Dashboard</span>
                </div>
                <label className="vd-switch">
                  <input
                    type="checkbox"
                    checked={Boolean(form.lowStockAlerts)}
                    onChange={(e) => setForm({ ...form, lowStockAlerts: e.target.checked })}
                  />
                  <span className="vd-switch-slider" />
                </label>
              </div>
            </div>
          </>
        )}
      </form>
    </div>
  );
};

export default Settings;
