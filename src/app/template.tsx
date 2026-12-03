import React from 'react';

export default function RootTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="page-entrance-transition">{children}</div>;
}
