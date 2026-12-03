const StatCard = ({ icon: Icon, label, value, subtext, tone = 'navy' }) => {
  return (
    <div className="vd-stat-card">
      <div className={`vd-stat-icon tone-${tone}`} aria-hidden="true">
        <Icon size={20} strokeWidth={2.2} />
      </div>
      <div className="vd-stat-info">
        <span className="vd-stat-label">{label}</span>
        <strong className="vd-stat-value">{value}</strong>
        {subtext && <span className="vd-stat-sub">{subtext}</span>}
      </div>
    </div>
  );
};

export default StatCard;
