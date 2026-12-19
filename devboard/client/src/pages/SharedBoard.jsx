import React from 'react';
import { useParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useBoard } from '../context/BoardContext';
import NotFound from './NotFound';

const SharedBoard = () => {
  const { token } = useParams();
  const { user, tasks, setTasks } = useBoard();
  const [sharedUser, setSharedUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (token) {
      fetch(`/api/share/${token}`)
        .then((res) => res.json())
        .then((data) => {
          setSharedUser(data.owner);
          setTasks(data.tasks);
          setLoading(false);
        })
        .catch(() => setLoading(false));
    } else if (user) {
      // No token shown to authenticated users — redirect or show home
      setLoading(false);
    } else {
      setLoading(false);
    }
  }, [token, user]);

  if (loading) return null;

  if (!sharedUser) return <NotFound/>;

  return (
    <div className="min-h-screen bg-[#f8f9fc] p-6">
      <div className="max-w-3xl mx-auto">
        <div className="bg-white rounded-lg p-6 shadow mb-6">
          <h1 className="text-2xl font-bold text-zinc-900 mb-2">
            {sharedUser}'s Board
          </h1>
          <p className="text-sm text-zinc-500">
            Shared publicly — no account required
          </p>
        </div>

        {sharedUser && (
          <div className="bg-white rounded-lg p-6 shadow">
            <h2 className="text-xl font-semibold text-zinc-900 mb-4">
              Tasks
            </h2>

            {tasks.length === 0 && (
              <p className="text-zinc-500 text-sm">
                No tasks yet.
              </p>
            )}

            <div className="space-y-4">
              {tasks.map((task) => (
                <div
                  key={task._id}
                  className="p-4 border rounded-lg border-zinc-200"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-medium text-zinc-900">
                        {task.title}
                      </h3>
                      <p className="text-zinc-500 text-xs mt-1">
                        {task.status} | {task.priority}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2 text-zinc-400 text-xs">
                    Created: {new Date(task.createdAt).toLocaleDateString()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SharedBoard;