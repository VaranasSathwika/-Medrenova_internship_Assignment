import React, { useState, useMemo } from 'react';
import {
  LayoutDashboard,
  Users,
  Trophy,
  Activity,
  BarChart2,
  MapPin,
  Search,
  ArrowUpDown,
  Zap,
  Target,
  Award,
  Shield,
  Percent,
  CheckCircle2
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  CartesianGrid,
  AreaChart,
  Area
} from 'recharts';

import iplData from './data/ipl_data.json';

// Styled colors for charts
const COLORS = {
  blue: '#3B82F6',
  green: '#10B981',
  purple: '#8B5CF6',
  pink: '#EC4899',
  gold: '#F59E0B',
  red: '#EF4444',
  teal: '#06B6D4',
  indigo: '#6366F1'
};

const CHART_COLORS = [
  COLORS.blue,
  COLORS.purple,
  COLORS.green,
  COLORS.pink,
  COLORS.gold,
  COLORS.teal,
  COLORS.indigo,
  COLORS.red
];

export default function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [season, setSeason] = useState('Overall');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Sort states
  const [batterSort, setBatterSort] = useState({ key: 'runs', direction: 'desc' });
  const [bowlerSort, setBowlerSort] = useState({ key: 'wickets', direction: 'desc' });
  const [teamSort, setTeamSort] = useState({ key: 'win_rate', direction: 'desc' });

  // Get available seasons
  const seasons = useMemo(() => {
    return ['Overall', ...iplData.metadata.seasons];
  }, []);

  // Filter & Format Team stats
  const teamStats = useMemo(() => {
    const dataForSeason = iplData.teams[season] || {};
    return Object.entries(dataForSeason).map(([name, stats]) => ({
      name,
      ...stats
    }));
  }, [season]);

  const sortedTeams = useMemo(() => {
    const key = teamSort.key;
    const isDesc = teamSort.direction === 'desc';
    return [...teamStats].sort((a, b) => {
      const aVal = a[key];
      const bVal = b[key];
      return isDesc ? bVal - aVal : aVal - bVal;
    });
  }, [teamStats, teamSort]);

  // Filter & Format Batting stats
  const battingData = useMemo(() => {
    const rawList = iplData.batting[season] || [];
    if (!searchQuery) return rawList;
    return rawList.filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [season, searchQuery]);

  const sortedBatting = useMemo(() => {
    const key = batterSort.key;
    const isDesc = batterSort.direction === 'desc';
    return [...battingData].sort((a, b) => {
      const aVal = a[key] ?? 0;
      const bVal = b[key] ?? 0;
      if (typeof aVal === 'string') {
        return isDesc ? bVal.localeCompare(aVal) : aVal.localeCompare(bVal);
      }
      return isDesc ? bVal - aVal : aVal - bVal;
    });
  }, [battingData, batterSort]);

  // Filter & Format Bowling stats
  const bowlingData = useMemo(() => {
    const rawList = iplData.bowling[season] || [];
    if (!searchQuery) return rawList;
    return rawList.filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [season, searchQuery]);

  const sortedBowling = useMemo(() => {
    const key = bowlerSort.key;
    const isDesc = bowlerSort.direction === 'desc';
    return [...bowlingData].sort((a, b) => {
      const aVal = a[key] ?? 0;
      const bVal = b[key] ?? 0;
      if (typeof aVal === 'string') {
        return isDesc ? bVal.localeCompare(aVal) : aVal.localeCompare(bVal);
      }
      return isDesc ? bVal - aVal : aVal - bVal;
    });
  }, [bowlingData, bowlerSort]);

  // Toss statistics
  const tossStats = useMemo(() => {
    return iplData.toss[season] || {
      tosses: 0, toss_winner_won: 0, decision_bat: 0, decision_field: 0,
      bat_first_won: 0, chase_won: 0, total_outcome_matches: 0
    };
  }, [season]);

  // Venue Statistics
  const venueStats = useMemo(() => {
    return Object.entries(iplData.venues).map(([name, stats]) => ({
      name,
      ...stats
    })).sort((a, b) => b.matches - a.matches);
  }, []);

  // Handlers for sorting
  const handleBatterSort = (key) => {
    setBatterSort(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'desc' ? 'asc' : 'desc'
    }));
  };

  const handleBowlerSort = (key) => {
    setBowlerSort(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'desc' ? 'asc' : 'desc'
    }));
  };

  const handleTeamSort = (key) => {
    setTeamSort(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'desc' ? 'asc' : 'desc'
    }));
  };

  // UI Top Cards Data
  const kpis = useMemo(() => {
    let totalMatches = 0;
    let topScorer = { name: 'N/A', runs: 0 };
    let topBowler = { name: 'N/A', wickets: 0 };
    let highestWinRateTeam = { name: 'N/A', winRate: 0 };

    if (season === 'Overall') {
      totalMatches = iplData.metadata.total_matches_processed;
    } else {
      // Sum matches played / 2
      totalMatches = Math.round(teamStats.reduce((sum, t) => sum + t.played, 0) / 2);
    }

    const bats = iplData.batting[season] || [];
    if (bats.length > 0) {
      topScorer = { name: bats[0].name, runs: bats[0].runs };
    }

    const bows = iplData.bowling[season] || [];
    if (bows.length > 0) {
      topBowler = { name: bows[0].name, wickets: bows[0].wickets };
    }

    if (teamStats.length > 0) {
      const sortedByWinRate = [...teamStats]
        .filter(t => t.played > (season === 'Overall' ? 20 : 5))
        .sort((a, b) => b.win_rate - a.win_rate);
      if (sortedByWinRate.length > 0) {
        highestWinRateTeam = { name: sortedByWinRate[0].name, winRate: sortedByWinRate[0].win_rate };
      }
    }

    return { totalMatches, topScorer, topBowler, highestWinRateTeam };
  }, [season, teamStats]);

  // Chart Components Styling Custom
  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div style={{
          background: 'rgba(14, 21, 36, 0.95)',
          border: '1px solid rgba(255,255,255,0.15)',
          padding: '12px 16px',
          borderRadius: '10px',
          boxShadow: '0 8px 16px rgba(0,0,0,0.4)',
          backdropFilter: 'blur(10px)',
          fontFamily: 'var(--font-body)'
        }}>
          <p style={{ margin: 0, fontWeight: 700, fontSize: '0.9rem', color: '#FFF' }}>{label}</p>
          {payload.map((p, idx) => (
            <p key={idx} style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: p.color || COLORS.blue, fontWeight: 600 }}>
              {p.name}: {p.value}
            </p>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="app-container">
      {/* Background Glowing Orbs */}
      <div className="glow-orbs">
        <div className="orb orb-1"></div>
        <div className="orb orb-2"></div>
        <div className="orb orb-3"></div>
      </div>

      {/* Sidebar Navigation */}
      <aside className="sidebar">
        <div className="logo-container">
          <div className="logo-icon">
            <Trophy className="nav-icon" style={{ color: '#FFF' }} />
          </div>
          <span className="logo-text">IPL Analytics</span>
        </div>

        <nav>
          <ul className="nav-links">
            <li>
              <div
                className={`nav-item ${activeTab === 'overview' ? 'active' : ''}`}
                onClick={() => { setActiveTab('overview'); setSearchQuery(''); }}
              >
                <LayoutDashboard className="nav-icon" />
                <span>Overview</span>
              </div>
            </li>
            <li>
              <div
                className={`nav-item ${activeTab === 'teams' ? 'active' : ''}`}
                onClick={() => { setActiveTab('teams'); setSearchQuery(''); }}
              >
                <Activity className="nav-icon" />
                <span>Team Standings</span>
              </div>
            </li>
            <li>
              <div
                className={`nav-item ${activeTab === 'batting' ? 'active' : ''}`}
                onClick={() => { setActiveTab('batting'); setSearchQuery(''); }}
              >
                <Users className="nav-icon" />
                <span>Batting Stats</span>
              </div>
            </li>
            <li>
              <div
                className={`nav-item ${activeTab === 'bowling' ? 'active' : ''}`}
                onClick={() => { setActiveTab('bowling'); setSearchQuery(''); }}
              >
                <Target className="nav-icon" />
                <span>Bowling Stats</span>
              </div>
            </li>
            <li>
              <div
                className={`nav-item ${activeTab === 'toss' ? 'active' : ''}`}
                onClick={() => { setActiveTab('toss'); setSearchQuery(''); }}
              >
                <Percent className="nav-icon" />
                <span>Toss Analysis</span>
              </div>
            </li>
            <li>
              <div
                className={`nav-item ${activeTab === 'venues' ? 'active' : ''}`}
                onClick={() => { setActiveTab('venues'); setSearchQuery(''); }}
              >
                <MapPin className="nav-icon" />
                <span>Venue Trends</span>
              </div>
            </li>
          </ul>
        </nav>

        <div className="sidebar-footer">
          <p>© Medrenova Internship</p>
          <p style={{ fontSize: '0.65rem', marginTop: '0.25rem' }}>IPL Analytics v1.0</p>
        </div>
      </aside>

      {/* Main Content */}
      <main className="main-content">
        {/* Header with Season Filter */}
        <header className="dashboard-header">
          <div className="header-title-container">
            <h1>IPL Analytics Hub</h1>
            <p className="header-subtitle">
              Interactive insights and data-driven performance metrics from ball-by-ball archives.
            </p>
          </div>
          
          <div className="filter-bar">
            <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Filter Season:</span>
            <select
              className="season-selector"
              value={season}
              onChange={(e) => setSeason(e.target.value)}
            >
              {seasons.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </header>

        {/* KPI Cards Grid */}
        <section className="kpi-grid">
          <div className="glass-card kpi-card">
            <div className="kpi-icon-wrapper blue">
              <Activity size={24} />
            </div>
            <div className="kpi-info">
              <h3>Matches Processed</h3>
              <div className="kpi-value">{kpis.totalMatches}</div>
            </div>
          </div>

          <div className="glass-card kpi-card">
            <div className="kpi-icon-wrapper purple">
              <Award size={24} />
            </div>
            <div className="kpi-info">
              <h3>Orange Cap Leader</h3>
              <div className="kpi-value" style={{ fontSize: '1.05rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '170px' }}>
                {kpis.topScorer.name}
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--accent-purple)', fontWeight: 700, marginTop: '2px' }}>{kpis.topScorer.runs} runs</p>
            </div>
          </div>

          <div className="glass-card kpi-card">
            <div className="kpi-icon-wrapper green">
              <Target size={24} />
            </div>
            <div className="kpi-info">
              <h3>Purple Cap Leader</h3>
              <div className="kpi-value" style={{ fontSize: '1.05rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '170px' }}>
                {kpis.topBowler.name}
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--accent-green)', fontWeight: 700, marginTop: '2px' }}>{kpis.topBowler.wickets} wickets</p>
            </div>
          </div>

          <div className="glass-card kpi-card">
            <div className="kpi-icon-wrapper gold">
              <Trophy size={24} />
            </div>
            <div className="kpi-info">
              <h3>Dominant Team</h3>
              <div className="kpi-value" style={{ fontSize: '1rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '170px' }}>
                {kpis.highestWinRateTeam.name}
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--accent-gold)', fontWeight: 700, marginTop: '2px' }}>
                {kpis.highestWinRateTeam.winRate}% win rate
              </p>
            </div>
          </div>
        </section>

        {/* View Tabs Switching */}
        {activeTab === 'overview' && (
          <div>
            <div className="dashboard-grid-2x1">
              {/* Main overall chart */}
              <div className="glass-card">
                <div className="card-header">
                  <h2 className="card-title">
                    <Trophy size={18} style={{ color: COLORS.purple }} />
                    Team Success Standings ({season})
                  </h2>
                </div>
                <div className="chart-container">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={teamStats.sort((a,b) => b.win_rate - a.win_rate).slice(0, 8)}
                      layout="vertical"
                      margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                    >
                      <XAxis type="number" stroke="#6B7280" domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
                      <YAxis dataKey="name" type="category" stroke="#6B7280" width={140} style={{ fontSize: '0.8rem', fontWeight: 600 }} />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="win_rate" name="Win Rate" fill="url(#blueGrad)" radius={[0, 8, 8, 0]}>
                        {teamStats.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Side statistics summary card */}
              <div className="glass-card">
                <div className="card-header">
                  <h2 className="card-title">
                    <Zap size={18} style={{ color: COLORS.gold }} />
                    Toss Impact Snapshot
                  </h2>
                </div>
                <div className="toss-stats-summary">
                  <div className="metric-row">
                    <span className="metric-label">Tosses Decided</span>
                    <span className="metric-number">{tossStats.tosses}</span>
                  </div>
                  <div className="metric-row">
                    <span className="metric-label">Toss Winner Won Match</span>
                    <span className="metric-number" style={{ color: COLORS.green }}>
                      {tossStats.tosses > 0 ? `${((tossStats.toss_winner_won / tossStats.total_outcome_matches) * 100).toFixed(1)}%` : '0%'}
                    </span>
                  </div>
                  <div className="metric-row">
                    <span className="metric-label">Chose to Bowl First</span>
                    <span className="metric-number" style={{ color: COLORS.blue }}>
                      {tossStats.tosses > 0 ? `${((tossStats.decision_field / tossStats.tosses) * 100).toFixed(1)}%` : '0%'}
                    </span>
                  </div>
                  <div className="metric-row">
                    <span className="metric-label">Chasing Teams Win Rate</span>
                    <span className="metric-number" style={{ color: COLORS.purple }}>
                      {tossStats.total_outcome_matches > 0 ? `${((tossStats.chase_won / tossStats.total_outcome_matches) * 100).toFixed(1)}%` : '0%'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="dashboard-grid-1x1">
              <div className="glass-card">
                <div className="card-header">
                  <h2 className="card-title">Top 5 Batsmen ({season})</h2>
                </div>
                <div className="table-wrapper">
                  <table className="custom-table">
                    <thead>
                      <tr>
                        <th>Player</th>
                        <th style={{ textAlign: 'right' }}>Runs</th>
                        <th style={{ textAlign: 'right' }}>Strike Rate</th>
                        <th style={{ textAlign: 'right' }}>Average</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(iplData.batting[season] || []).slice(0, 5).map((p, idx) => (
                        <tr key={idx}>
                          <td className="player-name-cell">{p.name}</td>
                          <td className="highlight-cell" style={{ textAlign: 'right' }}>{p.runs}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>{p.sr}%</td>
                          <td style={{ textAlign: 'right', color: COLORS.green, fontWeight: 700 }}>{p.avg}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="glass-card">
                <div className="card-header">
                  <h2 className="card-title">Top 5 Bowlers ({season})</h2>
                </div>
                <div className="table-wrapper">
                  <table className="custom-table">
                    <thead>
                      <tr>
                        <th>Player</th>
                        <th style={{ textAlign: 'right' }}>Wickets</th>
                        <th style={{ textAlign: 'right' }}>Overs</th>
                        <th style={{ textAlign: 'right' }}>Economy</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(iplData.bowling[season] || []).slice(0, 5).map((p, idx) => (
                        <tr key={idx}>
                          <td className="player-name-cell">{p.name}</td>
                          <td className="highlight-cell" style={{ textAlign: 'right', color: COLORS.green }}>{p.wickets}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>{p.overs}</td>
                          <td style={{ textAlign: 'right', color: COLORS.red, fontWeight: 700 }}>{p.econ}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'teams' && (
          <div className="glass-card">
            <div className="controls-header">
              <h2 className="card-title">
                <Activity size={18} style={{ color: COLORS.blue }} />
                IPL Team Standings & Success Ratios
              </h2>
              <div className="search-input-wrapper">
                <Search className="search-icon" />
                <input
                  type="text"
                  placeholder="Search team..."
                  className="search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            <div className="table-wrapper">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th onClick={() => handleTeamSort('name')}>Team Name <ArrowUpDown size={12} /></th>
                    <th style={{ textAlign: 'right' }} onClick={() => handleTeamSort('played')}>Played <ArrowUpDown size={12} /></th>
                    <th style={{ textAlign: 'right' }} onClick={() => handleTeamSort('won')}>Won <ArrowUpDown size={12} /></th>
                    <th style={{ textAlign: 'right' }} onClick={() => handleTeamSort('tied')}>Tied <ArrowUpDown size={12} /></th>
                    <th style={{ textAlign: 'right' }} onClick={() => handleTeamSort('no_result')}>No Result <ArrowUpDown size={12} /></th>
                    <th style={{ textAlign: 'right' }} onClick={() => handleTeamSort('win_rate')}>Win Rate <ArrowUpDown size={12} /></th>
                  </tr>
                </thead>
                <tbody>
                  {sortedTeams
                    .filter(t => t.name.toLowerCase().includes(searchQuery.toLowerCase()))
                    .map((t, idx) => (
                      <tr key={idx}>
                        <td className="player-name-cell">{t.name}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{t.played}</td>
                        <td style={{ textAlign: 'right', color: COLORS.green, fontWeight: 600 }}>{t.won}</td>
                        <td style={{ textAlign: 'right' }}>{t.tied}</td>
                        <td style={{ textAlign: 'right', color: 'var(--text-muted)' }}>{t.no_result}</td>
                        <td className="highlight-cell" style={{ textAlign: 'right', fontSize: '1rem' }}>
                          <span className={`pill ${t.win_rate >= 50 ? 'won' : 'lost'}`}>{t.win_rate}%</span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'batting' && (
          <div>
            <div className="glass-card" style={{ marginBottom: '2rem' }}>
              <div className="card-header">
                <h2 className="card-title">Runs vs. Strike Rate Comparison</h2>
              </div>
              <div className="chart-container">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={battingData.slice(0, 15)}>
                    <XAxis dataKey="name" stroke="#6B7280" tick={{ fontSize: 10 }} />
                    <YAxis yAxisId="left" stroke={COLORS.blue} tickFormatter={(v) => `${v}`} />
                    <YAxis yAxisId="right" orientation="right" stroke={COLORS.purple} tickFormatter={(v) => `${v}%`} />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend />
                    <Bar yAxisId="left" dataKey="runs" name="Runs" fill={COLORS.blue} radius={[4, 4, 0, 0]} />
                    <Line yAxisId="right" type="monotone" dataKey="sr" name="Strike Rate" stroke={COLORS.purple} strokeWidth={3} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card">
              <div className="controls-header">
                <h2 className="card-title">Batsmen Leaderboard ({season})</h2>
                <div className="search-input-wrapper">
                  <Search className="search-icon" />
                  <input
                    type="text"
                    placeholder="Search batsman..."
                    className="search-input"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </div>

              <div className="table-wrapper">
                <table className="custom-table">
                  <thead>
                    <tr>
                      <th onClick={() => handleBatterSort('name')}>Player Name <ArrowUpDown size={12} /></th>
                      <th style={{ textAlign: 'right' }} onClick={() => handleBatterSort('innings')}>Innings <ArrowUpDown size={12} /></th>
                      <th style={{ textAlign: 'right' }} onClick={() => handleBatterSort('runs')}>Runs <ArrowUpDown size={12} /></th>
                      <th style={{ textAlign: 'right' }} onClick={() => handleBatterSort('balls')}>Balls Faced <ArrowUpDown size={12} /></th>
                      <th style={{ textAlign: 'right' }} onClick={() => handleBatterSort('fours')}>Fours (4s) <ArrowUpDown size={12} /></th>
                      <th style={{ textAlign: 'right' }} onClick={() => handleBatterSort('sixes')}>Sixes (6s) <ArrowUpDown size={12} /></th>
                      <th style={{ textAlign: 'right' }} onClick={() => handleBatterSort('fifties')}>50s <ArrowUpDown size={12} /></th>
                      <th style={{ textAlign: 'right' }} onClick={() => handleBatterSort('hundreds')}>100s <ArrowUpDown size={12} /></th>
                      <th style={{ textAlign: 'right' }} onClick={() => handleBatterSort('avg')}>Average <ArrowUpDown size={12} /></th>
                      <th style={{ textAlign: 'right' }} onClick={() => handleBatterSort('sr')}>Strike Rate <ArrowUpDown size={12} /></th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedBatting.map((p, idx) => (
                      <tr key={idx}>
                        <td className="player-name-cell">{p.name}</td>
                        <td style={{ textAlign: 'right' }}>{p.innings}</td>
                        <td className="highlight-cell" style={{ textAlign: 'right' }}>{p.runs}</td>
                        <td style={{ textAlign: 'right' }}>{p.balls}</td>
                        <td style={{ textAlign: 'right', color: COLORS.pink }}>{p.fours}</td>
                        <td style={{ textAlign: 'right', color: COLORS.purple }}>{p.sixes}</td>
                        <td style={{ textAlign: 'right', color: COLORS.gold, fontWeight: 600 }}>{p.fifties}</td>
                        <td style={{ textAlign: 'right', color: COLORS.red, fontWeight: 700 }}>{p.hundreds}</td>
                        <td style={{ textAlign: 'right', color: COLORS.green, fontWeight: 600 }}>{p.avg}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{p.sr}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'bowling' && (
          <div>
            <div className="glass-card" style={{ marginBottom: '2rem' }}>
              <div className="card-header">
                <h2 className="card-title">Wickets vs. Economy Rate Comparison</h2>
              </div>
              <div className="chart-container">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bowlingData.slice(0, 15)}>
                    <XAxis dataKey="name" stroke="#6B7280" tick={{ fontSize: 10 }} />
                    <YAxis yAxisId="left" stroke={COLORS.green} tickFormatter={(v) => `${v}`} />
                    <YAxis yAxisId="right" orientation="right" stroke={COLORS.red} tickFormatter={(v) => `${v}`} />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend />
                    <Bar yAxisId="left" dataKey="wickets" name="Wickets" fill={COLORS.green} radius={[4, 4, 0, 0]} />
                    <Line yAxisId="right" type="monotone" dataKey="econ" name="Economy" stroke={COLORS.red} strokeWidth={3} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card">
              <div className="controls-header">
                <h2 className="card-title">Bowlers Leaderboard ({season})</h2>
                <div className="search-input-wrapper">
                  <Search className="search-icon" />
                  <input
                    type="text"
                    placeholder="Search bowler..."
                    className="search-input"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </div>

              <div className="table-wrapper">
                <table className="custom-table">
                  <thead>
                    <tr>
                      <th onClick={() => handleBowlerSort('name')}>Player Name <ArrowUpDown size={12} /></th>
                      <th style={{ textAlign: 'right' }} onClick={() => handleBowlerSort('innings')}>Innings <ArrowUpDown size={12} /></th>
                      <th style={{ textAlign: 'right' }} onClick={() => handleBowlerSort('overs')}>Overs <ArrowUpDown size={12} /></th>
                      <th style={{ textAlign: 'right' }} onClick={() => handleBowlerSort('runs_conceded')}>Runs Conceded <ArrowUpDown size={12} /></th>
                      <th style={{ textAlign: 'right' }} onClick={() => handleBowlerSort('wickets')}>Wickets <ArrowUpDown size={12} /></th>
                      <th style={{ textAlign: 'right' }} onClick={() => handleBowlerSort('econ')}>Economy <ArrowUpDown size={12} /></th>
                      <th style={{ textAlign: 'right' }} onClick={() => handleBowlerSort('avg')}>Average <ArrowUpDown size={12} /></th>
                      <th style={{ textAlign: 'right' }} onClick={() => handleBowlerSort('sr')}>Strike Rate <ArrowUpDown size={12} /></th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedBowling.map((p, idx) => (
                      <tr key={idx}>
                        <td className="player-name-cell">{p.name}</td>
                        <td style={{ textAlign: 'right' }}>{p.innings}</td>
                        <td style={{ textAlign: 'right' }}>{p.overs}</td>
                        <td style={{ textAlign: 'right', color: COLORS.pink }}>{p.runs_conceded}</td>
                        <td className="highlight-cell" style={{ textAlign: 'right', color: COLORS.green }}>{p.wickets}</td>
                        <td style={{ textAlign: 'right', color: COLORS.red, fontWeight: 600 }}>{p.econ}</td>
                        <td style={{ textAlign: 'right', color: COLORS.blue }}>{p.avg ?? 'N/A'}</td>
                        <td style={{ textAlign: 'right' }}>{p.sr ?? 'N/A'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'toss' && (
          <div>
            <div className="dashboard-grid-1x1">
              <div className="glass-card">
                <div className="card-header">
                  <h2 className="card-title">Toss Decisions Breakdown ({season})</h2>
                </div>
                <div className="chart-container" style={{ height: '320px' }}>
                  {tossStats.tosses > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={[
                            { name: 'Bowl First (Field)', value: tossStats.decision_field },
                            { name: 'Bat First', value: tossStats.decision_bat }
                          ]}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={100}
                          paddingAngle={5}
                          dataKey="value"
                        >
                          <Cell fill={COLORS.blue} />
                          <Cell fill={COLORS.purple} />
                        </Pie>
                        <Tooltip />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <div style={{ color: 'var(--text-muted)' }}>No match toss data recorded for this season.</div>
                  )}
                </div>
              </div>

              <div className="glass-card">
                <div className="card-header">
                  <h2 className="card-title">Match Outcome Correlation ({season})</h2>
                </div>
                <div className="chart-container" style={{ height: '320px' }}>
                  {tossStats.tosses > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={[
                            { name: 'Toss Winner Won Match', value: tossStats.toss_winner_won },
                            { name: 'Toss Winner Lost Match', value: tossStats.total_outcome_matches - tossStats.toss_winner_won }
                          ]}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={100}
                          paddingAngle={5}
                          dataKey="value"
                        >
                          <Cell fill={COLORS.green} />
                          <Cell fill={COLORS.red} />
                        </Pie>
                        <Tooltip />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <div style={{ color: 'var(--text-muted)' }}>No outcome matches.</div>
                  )}
                </div>
              </div>
            </div>

            <div className="glass-card">
              <div className="card-header">
                <h2 className="card-title">First Innings Batting vs. Chasing Outcome</h2>
              </div>
              <div className="chart-container" style={{ height: '240px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[
                      { name: 'Batting First Winner', value: tossStats.bat_first_won },
                      { name: 'Chasing (Field First) Winner', value: tossStats.chase_won }
                    ]}
                  >
                    <XAxis dataKey="name" stroke="#6B7280" />
                    <YAxis stroke="#6B7280" />
                    <Tooltip />
                    <Bar dataKey="value" name="Matches Won" fill={COLORS.teal} radius={[8, 8, 0, 0]}>
                      <Cell fill={COLORS.indigo} />
                      <Cell fill={COLORS.pink} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'venues' && (
          <div>
            <div className="glass-card" style={{ marginBottom: '2rem' }}>
              <div className="card-header">
                <h2 className="card-title">Average Innings Score by Top 10 Venues</h2>
              </div>
              <div className="chart-container" style={{ height: '340px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={venueStats.slice(0, 10)}>
                    <XAxis dataKey="name" stroke="#6B7280" tick={{ fontSize: 9 }} />
                    <YAxis stroke="#6B7280" />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend />
                    <Bar dataKey="avg_1st_runs" name="Avg 1st Inn Score" fill={COLORS.pink} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="avg_2nd_runs" name="Avg 2nd Inn Score" fill={COLORS.blue} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card">
              <div className="card-header">
                <h2 className="card-title">Detailed Venue Statistics</h2>
              </div>
              <div className="table-wrapper">
                <table className="custom-table">
                  <thead>
                    <tr>
                      <th>Venue Name</th>
                      <th style={{ textAlign: 'right' }}>Matches Played</th>
                      <th style={{ textAlign: 'right' }}>Bat First Won</th>
                      <th style={{ textAlign: 'right' }}>Chase Won</th>
                      <th style={{ textAlign: 'right' }}>Avg 1st Innings</th>
                      <th style={{ textAlign: 'right' }}>Avg 2nd Innings</th>
                      <th style={{ textAlign: 'right' }}>Highest Score</th>
                      <th style={{ textAlign: 'right' }}>Toss Bat First</th>
                      <th style={{ textAlign: 'right' }}>Toss Bowl First</th>
                    </tr>
                  </thead>
                  <tbody>
                    {venueStats.map((v, idx) => (
                      <tr key={idx}>
                        <td className="player-name-cell">{v.name}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{v.matches}</td>
                        <td style={{ textAlign: 'right', color: COLORS.green }}>{v.bat_first_won}</td>
                        <td style={{ textAlign: 'right', color: COLORS.blue }}>{v.chase_won}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{v.avg_1st_runs}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{v.avg_2nd_runs}</td>
                        <td className="highlight-cell" style={{ textAlign: 'right', color: COLORS.gold }}>{v.highest_score}</td>
                        <td style={{ textAlign: 'right', color: COLORS.purple }}>{v.toss_bat}</td>
                        <td style={{ textAlign: 'right', color: COLORS.teal }}>{v.toss_field}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
