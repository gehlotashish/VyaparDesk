import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  MapPin,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  isValidEmail,
  isValidIndianMobile,
  PINCODE_REGEX,
} from './authValidation';
import './auth.css';

const BUSINESS_TYPES = [
  'Retail Store',
  'Wholesale / Distributor',
  'Supermarket / Kirana',
  'Manufacturer',
  'Service Provider',
];

const BUSINESS_CATEGORIES = [
  'Grocery & FMCG',
  'Electronics & Appliances',
  'Fashion & Apparel',
  'Hardware & Electrical',
  'Pharmacy & Healthcare',
  'General Store',
  'Other',
];

const INDIAN_STATES = [
  'Rajasthan',
  'Maharashtra',
  'Delhi',
  'Gujarat',
  'Karnataka',
  'Tamil Nadu',
  'Uttar Pradesh',
  'Madhya Pradesh',
  'West Bengal',
  'Telangana',
];

const STEPS = [
  { num: 1, label: 'Business Info' },
  { num: 2, label: 'Contact Details' },
  { num: 3, label: 'Complete' },
];

const Onboarding = () => {
  const navigate = useNavigate();
  const { user, completeOnboarding } = useAuth();
  const { success } = useToast();

  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    businessName: user?.businessName || '',
    businessType: user?.businessType || 'Retail Store',
    businessCategory: user?.businessCategory || 'Grocery & FMCG',
    address: user?.address || '',
    mobile: user?.mobile || '',
    email: user?.email || '',
    state: user?.state || 'Rajasthan',
    city: user?.city || '',
    pincode: user?.pincode || '',
  });

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: '' }));
  };

  const validateStep = (targetStep) => {
    const next = {};

    if (targetStep === 1) {
      if (!form.businessName.trim()) {
        next.businessName = 'Business name is required.';
      }
    }

    if (targetStep === 2) {
      if (form.mobile.trim() && !isValidIndianMobile(form.mobile)) {
        next.mobile = 'Enter a valid 10-digit Indian mobile number.';
      }
      if (form.email.trim() && !isValidEmail(form.email)) {
        next.email = 'Enter a valid email address.';
      }
      if (form.pincode.trim() && !PINCODE_REGEX.test(form.pincode.trim())) {
        next.pincode = 'Pincode must be 6 digits.';
      }
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleNext = () => {
    if (!validateStep(step)) return;
    setStep((prev) => Math.min(3, prev + 1));
  };

  const handleSkipStep = () => {
    setErrors({});
    setStep((prev) => Math.min(3, prev + 1));
  };

  const handleFinish = async () => {
    setSaving(true);
    try {
      await completeOnboarding({
        ...form,
      });
      success(`Welcome to VyaparDesk, ${form.businessName || 'Partner'}!`);
      navigate('/dashboard', { replace: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-container wide">
        <div className="auth-brand">
          <div className="auth-brand-icon" aria-hidden="true">
            <TrendingUp size={22} strokeWidth={2.4} />
          </div>
          <div className="auth-brand-copy">
            <h2>
              Vyapar<span>Desk</span>
            </h2>
            <p>Business Setup Wizard</p>
          </div>
        </div>

        {/* Stepper */}
        <div className="onboarding-stepper" aria-label="Onboarding steps">
          {STEPS.map((item) => {
            const stateClass =
              step > item.num ? 'done' : step === item.num ? 'active' : '';
            return (
              <div key={item.num} className={`stepper-item ${stateClass}`}>
                <span className="stepper-num">
                  {step > item.num ? <Check size={13} strokeWidth={3} /> : item.num}
                </span>
                <span>{item.label}</span>
              </div>
            );
          })}
        </div>

        <div className="auth-card">
          {step === 1 && (
            <>
              <div className="auth-card-head">
                <h1>
                  <Building2
                    size={20}
                    style={{ verticalAlign: 'text-bottom', marginRight: 8, color: '#ff8500' }}
                  />
                  Step 1: Business Information
                </h1>
                <p>Tell us about your business so we can tailor invoices and categories.</p>
              </div>

              <div className="auth-grid-2">
                <div className="auth-field full">
                  <label htmlFor="ob-bname">Business Name *</label>
                  <input
                    id="ob-bname"
                    className={`auth-input no-icon ${errors.businessName ? 'invalid' : ''}`}
                    value={form.businessName}
                    onChange={(e) => updateField('businessName', e.target.value)}
                    placeholder="e.g., Sharma General Store"
                  />
                  {errors.businessName && (
                    <span className="auth-error">{errors.businessName}</span>
                  )}
                </div>

                <div className="auth-field">
                  <label htmlFor="ob-btype">Business Type</label>
                  <select
                    id="ob-btype"
                    className="auth-select no-icon"
                    value={form.businessType}
                    onChange={(e) => updateField('businessType', e.target.value)}
                  >
                    {BUSINESS_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="auth-field">
                  <label htmlFor="ob-bcat">Business Category</label>
                  <select
                    id="ob-bcat"
                    className="auth-select no-icon"
                    value={form.businessCategory}
                    onChange={(e) => updateField('businessCategory', e.target.value)}
                  >
                    {BUSINESS_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="auth-field full">
                  <label htmlFor="ob-addr">Business Address (optional)</label>
                  <input
                    id="ob-addr"
                    className="auth-input no-icon"
                    value={form.address}
                    onChange={(e) => updateField('address', e.target.value)}
                    placeholder="Shop / Street / Market locality"
                  />
                </div>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="auth-card-head">
                <h1>
                  <MapPin
                    size={20}
                    style={{ verticalAlign: 'text-bottom', marginRight: 8, color: '#ff8500' }}
                  />
                  Step 2: Contact Details
                </h1>
                <p>Used on printed bills and customer communications (optional fields can be skipped).</p>
              </div>

              <div className="auth-grid-2">
                <div className="auth-field">
                  <label htmlFor="ob-mobile">Mobile Number</label>
                  <input
                    id="ob-mobile"
                    type="tel"
                    maxLength={10}
                    className={`auth-input no-icon ${errors.mobile ? 'invalid' : ''}`}
                    value={form.mobile}
                    onChange={(e) =>
                      updateField('mobile', e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                    placeholder="10-digit mobile"
                  />
                  {errors.mobile && <span className="auth-error">{errors.mobile}</span>}
                </div>

                <div className="auth-field">
                  <label htmlFor="ob-email">Business Email</label>
                  <input
                    id="ob-email"
                    type="email"
                    className={`auth-input no-icon ${errors.email ? 'invalid' : ''}`}
                    value={form.email}
                    onChange={(e) => updateField('email', e.target.value)}
                    placeholder="billing@business.in"
                  />
                  {errors.email && <span className="auth-error">{errors.email}</span>}
                </div>

                <div className="auth-field">
                  <label htmlFor="ob-state">State</label>
                  <select
                    id="ob-state"
                    className="auth-select no-icon"
                    value={form.state}
                    onChange={(e) => updateField('state', e.target.value)}
                  >
                    {INDIAN_STATES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="auth-field">
                  <label htmlFor="ob-city">City (optional)</label>
                  <input
                    id="ob-city"
                    className="auth-input no-icon"
                    value={form.city}
                    onChange={(e) => updateField('city', e.target.value)}
                    placeholder="e.g., Jaipur"
                  />
                </div>

                <div className="auth-field">
                  <label htmlFor="ob-pin">Pincode (optional)</label>
                  <input
                    id="ob-pin"
                    maxLength={6}
                    className={`auth-input no-icon ${errors.pincode ? 'invalid' : ''}`}
                    value={form.pincode}
                    onChange={(e) =>
                      updateField('pincode', e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    placeholder="6-digit pincode"
                  />
                  {errors.pincode && <span className="auth-error">{errors.pincode}</span>}
                </div>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="auth-card-head" style={{ textAlign: 'center' }}>
                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 16,
                    background: '#ecfdf5',
                    color: '#16a34a',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 10,
                  }}
                >
                  <CheckCircle2 size={30} />
                </div>
                <h1>Setup Complete! Welcome to VyaparDesk</h1>
                <p>
                  Your workspace for <strong>{form.businessName}</strong> is ready. Review your
                  summary below and jump straight to your Dashboard.
                </p>
              </div>

              <div className="onboarding-summary-grid">
                <div className="summary-kv">
                  <span>Business Name</span>
                  <strong>{form.businessName || '—'}</strong>
                </div>
                <div className="summary-kv">
                  <span>Type &amp; Category</span>
                  <strong>
                    {form.businessType} • {form.businessCategory}
                  </strong>
                </div>
                <div className="summary-kv">
                  <span>Contact</span>
                  <strong>
                    {form.mobile || '—'} {form.email ? `• ${form.email}` : ''}
                  </strong>
                </div>
                <div className="summary-kv">
                  <span>Location</span>
                  <strong>
                    {[form.city, form.state, form.pincode].filter(Boolean).join(', ') || '—'}
                  </strong>
                </div>
              </div>
            </>
          )}

          <div className="onboarding-actions">
            <div>
              {step > 1 && (
                <button
                  type="button"
                  className="auth-btn-outline"
                  onClick={() => setStep((prev) => Math.max(1, prev - 1))}
                >
                  <ArrowLeft size={15} /> Back
                </button>
              )}
            </div>

            <div className="onboarding-right-btns">
              {step === 2 && (
                <button type="button" className="auth-skip-btn" onClick={handleSkipStep}>
                  Skip for now
                </button>
              )}

              {step < 3 ? (
                <button
                  type="button"
                  className="auth-btn-primary"
                  style={{ width: 'auto', padding: '0 22px' }}
                  onClick={handleNext}
                >
                  <span>Continue</span>
                  <ArrowRight size={16} />
                </button>
              ) : (
                <button
                  type="button"
                  className="auth-btn-primary"
                  style={{ width: 'auto', padding: '0 24px' }}
                  disabled={saving}
                  onClick={handleFinish}
                >
                  <Sparkles size={16} />
                  <span>{saving ? 'Preparing Workspace...' : 'Go to Dashboard'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Onboarding;
