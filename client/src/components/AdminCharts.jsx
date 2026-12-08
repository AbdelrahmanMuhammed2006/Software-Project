import React from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Title, Tooltip, Legend);

export default function AdminCharts({ charts }) {
  if (!charts) return null;

  const statusLabels = Object.keys(charts.requestsByStatus || {});
  const statusValues = Object.values(charts.requestsByStatus || {});

  const urgencyLabels = Object.keys(charts.requestsByUrgency || {});
  const urgencyValues = Object.values(charts.requestsByUrgency || {});

  const statusChartData = {
    labels: statusLabels,
    datasets: [
      {
        label: 'Requests by Status',
        data: statusValues,
        backgroundColor: ['#6c757d', '#0dcaf0', '#ffc107', '#198754', '#212529', '#dc3545'],
        borderRadius: 6
      }
    ]
  };

  const urgencyChartData = {
    labels: urgencyLabels,
    datasets: [
      {
        label: 'Requests by Urgency',
        data: urgencyValues,
        backgroundColor: ['#0d6efd', '#fd7e14', '#dc3545']
      }
    ]
  };

  return (
    <div className="row g-3 mb-4">
      <div className="col-lg-8">
        <div className="card shadow-sm h-100">
          <div className="card-header bg-white fw-bold">Request Volume by Lifecycle Status</div>
          <div className="card-body" style={{ height: '260px' }}>
            <Bar
              data={statusChartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } }
              }}
            />
          </div>
        </div>
      </div>
      <div className="col-lg-4">
        <div className="card shadow-sm h-100">
          <div className="card-header bg-white fw-bold">Breakdown Urgency Distribution</div>
          <div className="card-body" style={{ height: '260px' }}>
            <Doughnut
              data={urgencyChartData}
              options={{
                responsive: true,
                maintainAspectRatio: false
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
