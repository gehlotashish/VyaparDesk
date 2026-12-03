import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  HelpCircle,
  Mail,
  MessageSquare,
  Package,
  Phone,
  Search,
  Send,
  ShoppingCart,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { extractApiError } from '../../services/api';
import { supportApi } from '../../services/vyaparApi';

const DOC_CARDS = [
  {
    title: 'Sales & POS Billing Guide',
    desc: 'Create fast bills, apply discounts, select GST supply type, and print receipts.',
    route: '/sales',
    Icon: ShoppingCart,
    tone: '#eff6ff',
    color: '#2563eb',
  },
  {
    title: 'Inventory & Stock Alerts',
    desc: 'Set minimum stock thresholds, log stock movements, and run manual adjustments.',
    route: '/inventory',
    Icon: Package,
    tone: '#fff7ed',
    color: '#ff8500',
  },
  {
    title: 'GST & Tax Filing Reports',
    desc: 'Review CGST, SGST, IGST slab breakdowns and export GSTR-1 CSV reports.',
    route: '/gst-reports',
    Icon: FileSpreadsheet,
    tone: '#ecfdf5',
    color: '#16a34a',
  },
  {
    title: 'Customers & Udhaar Ledger',
    desc: 'Track credit sales, outstanding customer balances, and settle partial dues.',
    route: '/customers',
    Icon: BookOpen,
    tone: '#f5f3ff',
    color: '#7c3aed',
  },
];

const FAQS = [
  {
    q: 'How does stock automatically update after a sale or purchase?',
    a: 'Every completed invoice in Sales / POS deducts sold quantities from your product inventory and logs an OUT entry in Inventory → Stock Movements. Purchase bills increment stock similarly.',
  },
  {
    q: 'How are CGST, SGST, and IGST calculated in GST Reports?',
    a: 'Intra-state invoices split the GST tax equally into CGST and SGST. Inter-state invoices allocate 100% of the tax to IGST. You can choose the supply type per bill in POS or set a default in Settings.',
  },
  {
    q: 'How do I record partial payments or Udhaar (credit) bills?',
    a: 'In Sales / POS, select "Credit" as the payment method and enter the amount received upfront (or 0 for full credit). Pending balances appear automatically on the Customer ledger, Business Alerts, and Udhaar / Payments.',
  },
  {
    q: 'Can I search products, customers, or invoices from anywhere?',
    a: 'Yes! Press Ctrl + K (or click the top search bar) from any page to instantly jump to matching products, bills, customers, or suppliers.',
  },
];

const Help = () => {
  const { success, error } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [openFaqIndex, setOpenFaqIndex] = useState(0);
  const [ticket, setTicket] = useState({
    subject: '',
    category: 'Billing & POS',
    message: '',
  });

  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return FAQS;
    return FAQS.filter(
      (item) => item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const handleSubmitTicket = async (e) => {
    e.preventDefault();
    if (!ticket.subject.trim() || !ticket.message.trim()) {
      error('Please enter a subject and message');
      return;
    }
    try {
      const created = await supportApi.submitTicket(ticket);
      success(`Support request #${created.ticketRef} submitted! Our team will respond shortly.`);
      setTicket({ subject: '', category: 'Billing & POS', message: '' });
    } catch (err) {
      error(extractApiError(err, 'Failed to submit support request'));
    }
  };

  return (
    <div className="vd-page">
      <div className="vd-page-header">
        <div className="vd-page-title-block">
          <h1>Help &amp; Support Center</h1>
          <p>Quick guides, frequently asked questions, and direct VyaparDesk support</p>
        </div>
        <div className="vd-page-actions">
          <div className="vd-search-box" style={{ minWidth: 280 }}>
            <Search size={16} />
            <input
              type="text"
              placeholder="Search help topics & FAQs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Documentation Cards */}
      <div className="vd-stats-grid">
        {DOC_CARDS.map((card) => {
          const CardIcon = card.Icon;
          return (
            <Link
              key={card.title}
              to={card.route}
              className="vd-stat-card"
              style={{
                flexDirection: 'column',
                alignItems: 'flex-start',
                textDecoration: 'none',
                gap: 10,
              }}
            >
              <div
                className="vd-stat-icon"
                style={{ backgroundColor: card.tone, color: card.color }}
              >
                <CardIcon size={20} />
              </div>
              <div>
                <strong style={{ color: '#102447', fontSize: 14.5, display: 'block' }}>
                  {card.title}
                </strong>
                <span style={{ color: '#64748b', fontSize: 12.5, display: 'block', marginTop: 4 }}>
                  {card.desc}
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      <div className="vd-grid-main-aside">
        {/* FAQ Section */}
        <div className="vd-surface-card">
          <div className="vd-card-head">
            <div>
              <h2>
                <HelpCircle size={18} /> Frequently Asked Questions
              </h2>
              <p>Common workflows and troubleshooting tips</p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {filteredFaqs.length === 0 ? (
              <div className="vd-empty">
                <p>No FAQ items match &ldquo;{searchQuery}&rdquo;.</p>
              </div>
            ) : (
              filteredFaqs.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={item.q}
                    style={{
                      border: '1px solid #e5eaf2',
                      borderRadius: 12,
                      overflow: 'hidden',
                      background: isOpen ? '#f8fafc' : '#ffffff',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                      style={{
                        width: '100%',
                        border: 'none',
                        background: 'transparent',
                        padding: '14px 16px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        textAlign: 'left',
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                        fontSize: 14,
                        fontWeight: 600,
                        color: '#102447',
                      }}
                    >
                      <span>{item.q}</span>
                      {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                    {isOpen && (
                      <div
                        style={{
                          padding: '0 16px 14px',
                          fontSize: 13.5,
                          color: '#475569',
                          lineHeight: 1.55,
                        }}
                      >
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Contact Support */}
        <div className="vd-surface-card">
          <div className="vd-card-head">
            <div>
              <h2>
                <MessageSquare size={18} /> Contact Support
              </h2>
              <p>Need help with billing, GST, or account setup?</p>
            </div>
          </div>

          <form
            onSubmit={handleSubmitTicket}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <div className="vd-field">
              <label htmlFor="h-cat">Topic</label>
              <select
                id="h-cat"
                className="vd-select"
                value={ticket.category}
                onChange={(e) => setTicket({ ...ticket, category: e.target.value })}
              >
                <option value="Billing & POS">Billing &amp; POS</option>
                <option value="Inventory & Stock">Inventory &amp; Stock</option>
                <option value="GST & Reports">GST &amp; Reports</option>
                <option value="Account & Settings">Account &amp; Settings</option>
              </select>
            </div>

            <div className="vd-field">
              <label htmlFor="h-sub">Subject *</label>
              <input
                id="h-sub"
                className="vd-input"
                placeholder="Brief summary of your question"
                value={ticket.subject}
                onChange={(e) => setTicket({ ...ticket, subject: e.target.value })}
              />
            </div>

            <div className="vd-field">
              <label htmlFor="h-msg">Message *</label>
              <textarea
                id="h-msg"
                className="vd-textarea"
                placeholder="Describe what you need help with..."
                value={ticket.message}
                onChange={(e) => setTicket({ ...ticket, message: e.target.value })}
              />
            </div>

            <button type="submit" className="vd-btn vd-btn-primary">
              <Send size={15} /> Send Support Request
            </button>
          </form>

          <div
            style={{
              marginTop: 18,
              paddingTop: 14,
              borderTop: '1px solid #e5eaf2',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              fontSize: 13,
              color: '#475569',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Phone size={15} color="#ff8500" />
              <span>Support Helpline: +91 1800-120-4567 (Mon–Sat, 9 AM – 7 PM)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Mail size={15} color="#102447" />
              <span>support@vyapardesk.in</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Help;
