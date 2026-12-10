import { useMemo, useState } from 'react';
import Link from 'next/link';
import { CheckRounded, KeyboardArrowDownOutlined } from '@mui/icons-material';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  useTheme,
} from '@mui/material';
import Typography from '@mui/material/Typography';

import type { User, Workshop } from '@/types';
import { paths } from '@/paths';

interface Props {
  representative: User;
  representatives: User[];
  workshops: Workshop[];
}

/**
 * A Card showing information about a Representative
 * @param representative - Representative
 * @param representatives - All representatives, used to resolve the workshop delegate and alternate
 * @param workshops - List of Workshops
 * @returns Representative mobile card
 */
export function MobileRepresentativeCard(props: Props): JSX.Element {
  const { representative, representatives, workshops } = props;
  const [expanded, setExpanded] = useState<boolean>(false);

  const theme = useTheme();

  const workshop = useMemo(() => {
    return workshops.find((item) => item.id === representative.workshop_id);
  }, [representative, workshops]);

  const delegate = useMemo(() => {
    if (!workshop?.delegate_id) {
      return null;
    }
    return (
      representatives.find((rep) => rep.id === workshop.delegate_id) ?? null
    );
  }, [representatives, workshop]);

  const alternate = useMemo(() => {
    if (!workshop?.alternate_id) {
      return null;
    }
    return (
      representatives.find((rep) => rep.id === workshop.alternate_id) ?? null
    );
  }, [representatives, workshop]);

  return (
    <Accordion expanded={expanded} onChange={() => setExpanded(!expanded)}>
      <AccordionSummary
        sx={{
          p: 2,
        }}
        expandIcon={
          <Box
            sx={{
              color: theme.palette.text.primary,
            }}
          >
            <KeyboardArrowDownOutlined />
          </Box>
        }
      >
        <Typography>{representative.name}</Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Box
          display="flex"
          flexDirection="row"
          justifyContent="space-between"
          p={2}
          borderTop={`1px solid ${theme.palette.divider}`}
        >
          <Typography variant="h6" fontWeight="600">
            Delegate:
          </Typography>
          <Box display="flex" flexDirection="row" gap={1}>
            {delegate ? (
              <Link
                href={paths.representatives.representative + delegate.id}
                style={{
                  color: '#FFFFFF',
                }}
              >
                <Typography variant="h6">
                  {delegate.name || 'Not Found'}
                </Typography>
              </Link>
            ) : (
              <Typography variant="h6">Not Found</Typography>
            )}
            {delegate?.id === workshop?.active_voter_id && (
              <CheckRounded color="success" />
            )}
          </Box>
        </Box>
        <Box
          display="flex"
          flexDirection="row"
          justifyContent="space-between"
          p={2}
          borderTop={`1px solid ${theme.palette.divider}`}
        >
          <Typography variant="h6" fontWeight="600">
            Alternate:
          </Typography>
          <Box display="flex" flexDirection="row" gap={1}>
            {alternate ? (
              <Link
                href={paths.representatives.representative + alternate.id}
                style={{
                  color: '#FFFFFF',
                }}
              >
                <Typography variant="h6">
                  {alternate.name || 'Not Found'}
                </Typography>
              </Link>
            ) : (
              <Typography variant="h6">Not Found</Typography>
            )}

            {alternate?.id === workshop?.active_voter_id && (
              <CheckRounded color="success" />
            )}
          </Box>
        </Box>
        <Box
          display="flex"
          flexDirection="row"
          justifyContent="space-between"
          p={2}
          borderTop={`1px solid ${theme.palette.divider}`}
        >
          <Typography variant="h6" fontWeight="600">
            Workshop:
          </Typography>
          <Box display="flex" flexDirection="row" gap={1}>
            <Typography variant="h6">
              {workshop?.name || 'Not Found'}
            </Typography>
          </Box>
        </Box>
        <Box
          display="flex"
          flexDirection="row"
          justifyContent="space-between"
          p={2}
          borderTop={`1px solid ${theme.palette.divider}`}
        >
          <Typography variant="h6" fontWeight="600">
            Active Voter:
          </Typography>
          <Box display="flex" flexDirection="row" gap={1}>
            <Typography variant="h6">
              {workshop?.active_voter_id === delegate?.id
                ? 'Delegate'
                : workshop?.active_voter_id === alternate?.id
                  ? 'Alternate'
                  : 'Not Found'}
            </Typography>
          </Box>
        </Box>
      </AccordionDetails>
    </Accordion>
  );
}
