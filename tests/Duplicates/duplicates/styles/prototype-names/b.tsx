import styled from "styled-components";

const constructor = styled.section`
  padding: 18px;
  background: #f0f0f0;
  border-radius: 8px;
`;

const Label = styled.span`
  cursor: pointer;
  opacity: 0.85;
`;

export const toString = () => (
  <constructor>
    <Label>Monthly offer</Label>
  </constructor>
);
