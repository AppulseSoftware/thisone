import {
  Badge,
  Box,
  Button,
  Card,
  ChakraProvider,
  defaultSystem,
  Heading,
  HStack,
  Popover,
  Portal,
  Stack,
  Switch,
  Text,
  Textarea,
} from "@chakra-ui/react";
import { createThisone, pageSource } from "@appulse/thisone";
import { Thisone, useThisone } from "@appulse/thisone-react";
import { createRoot } from "react-dom/client";
import { memoryTransport } from "./transport.js";

const thisone = createThisone({ transport: memoryTransport(), source: pageSource() });

function App() {
  return (
    <ChakraProvider value={defaultSystem}>
      <Thisone.Root controller={thisone}>
        <Box maxW="2xl" mx="auto" p="10">
          <HStack justify="space-between" mb="8">
            <Heading size="2xl">Invoices</Heading>
            <Thisone.Trigger render={<Button colorPalette="teal" />}>Leave a comment</Thisone.Trigger>
          </HStack>
          <Stack gap="4">
            {["Halden Bakery", "Studio Kvist"].map((customer) => (
              <Card.Root key={customer} className="invoice">
                <Card.Body>
                  <Card.Title>{customer}</Card.Title>
                  <Card.Description>Due in 14 days</Card.Description>
                </Card.Body>
              </Card.Root>
            ))}
          </Stack>
          <CommentList />
        </Box>
        <CommentPopover />
      </Thisone.Root>
    </ChakraProvider>
  );
}

/** Chakra's popover, field and switch, with the behaviour of the Thisone parts. */
function CommentPopover() {
  const { phase, anchor, cancel } = useThisone();
  return (
    <Popover.Root
      open={phase === "composing" || phase === "sending"}
      onOpenChange={({ open }) => !open && cancel()}
      closeOnInteractOutside={false}
      positioning={{ placement: "bottom-start", getAnchorRect: () => anchor?.getBoundingClientRect() ?? null }}
      lazyMount
      unmountOnExit
    >
      <Portal>
        <Popover.Positioner>
          <Popover.Content>
            <Popover.Body>
              <Thisone.Composer render={<Stack as="form" gap="3" />}>
                <Box h="28" overflow="hidden" rounded="md" bg="bg.muted">
                  <Thisone.Screenshot width="100%" height="100%" />
                </Box>
                <Thisone.Body render={<Textarea />} aria-label="Comment" placeholder="What should change?" />
                <Switch.Root name="screenshot" defaultChecked size="sm">
                  <Switch.HiddenInput />
                  <Switch.Control />
                  <Switch.Label>Send screenshot</Switch.Label>
                </Switch.Root>
                <Thisone.ErrorMessage render={<Text color="fg.error" />} />
                <HStack justify="end">
                  <Thisone.Cancel render={<Button variant="ghost" size="sm" />}>Cancel</Thisone.Cancel>
                  <Thisone.Submit render={<Button colorPalette="teal" size="sm" />}>Send</Thisone.Submit>
                </HStack>
              </Thisone.Composer>
            </Popover.Body>
          </Popover.Content>
        </Popover.Positioner>
      </Portal>
    </Popover.Root>
  );
}

function CommentList() {
  const { comments } = useThisone();
  return (
    <Stack mt="8" gap="2">
      {comments.map((comment) => (
        <HStack key={comment.id} className="comment">
          <Badge colorPalette="teal">{comment.hasScreenshot ? "With screenshot" : "Text only"}</Badge>
          <Text>{comment.body}</Text>
        </HStack>
      ))}
    </Stack>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(<App />);
