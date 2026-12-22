import styled from "styled-components";

const Section = styled.section`
  padding: 18px;
  background: #f0f0f0;
  border-radius: 8px;
`;

const Title = styled.h2`
  font-size: 17px;
  color: #1a1a1a;
  letter-spacing: 0.4px;
`;

const Row = styled.div`
  display: flex;
  gap: 14px;
  box-shadow: 0 1px 3px #00000020;
`;

const Label = styled.span`
  cursor: pointer;
  opacity: 0.85;
`;

const TrackButton = styled.button`
  cursor: pointer;
`;

export const PromoBox = () => (
  <Section onMouseEnter={open}>
    <Title>Weekly deal</Title>
    <Row>
      <Badge tone="muted" count={2} />
      <Label>Ends soon</Label>
    </Row>
    <TrackButton type="button" aria-pressed={active} onClick={toggle}>
      Track
    </TrackButton>
  </Section>
);
